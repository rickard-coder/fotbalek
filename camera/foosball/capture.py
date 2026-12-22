"""ffmpeg processes: the warped analysis feed and the rolling clip buffer."""

from __future__ import annotations

import collections
import glob
import json
import logging
import os
import queue
import subprocess
import threading
import time

from .vision import BallDetector

log = logging.getLogger("foosball.capture")

# A camera that is switched off while nobody plays is the normal state, so an outage is
# retried forever. After the camera is back the picture must follow within a minute even
# in the worst case: a connect that hangs until the watchdog ends it, then the longest
# wait, a new connect, and the ~6 s the detector needs to learn the pitch lines.
STALL_S = 10.0  # frames stopped for this long: ffmpeg hangs
CONNECT_S = 15.0  # no frame this long after the start: the connect hangs
WATCHDOG_S = 2.0
RETRY_CAP_S = 15.0
# ffmpeg gives up on a silent socket by itself; the clip recorder has no watchdog.
RTSP_IN = ["-rtsp_transport", "tcp", "-timeout", str(int(STALL_S * 1e6))]  # microseconds


class Backoff:
    """Retry pacing and logging for an ffmpeg that reads the camera stream.

    The wait doubles from 3 s to RETRY_CAP_S; a run of healthy_s or longer starts over
    at 3 s. An outage logs one line when it starts and one when the stream is back.
    ran_s counts from the first data, not from the start: a connect that hangs until
    the watchdog kills it delivered nothing, so it is a failure, not a healthy run.
    """

    def __init__(self, name: str, first: float = 3.0, cap: float = RETRY_CAP_S, healthy_s: float = 30.0,
                 clock=time.time):
        self.name = name
        self.first, self.cap, self.healthy_s = first, cap, healthy_s
        self.clock = clock
        self.delay = first
        self.down_since: float | None = None

    def ended(self, ran_s: float, rc, why: str = "") -> float:
        """ffmpeg ended after delivering for ran_s seconds; log once and return how long to wait."""
        self.running(ran_s)
        if self.down_since is None:
            self.down_since = self.clock()
            log.info("%s: no stream (rc=%s)%s, retrying at most every %.0f s",
                     self.name, rc, f": {why}" if why else "", self.cap)
        wait = self.delay
        self.delay = min(self.delay * 2, self.cap)
        return wait

    def running(self, ran_s: float) -> None:
        """Called while ffmpeg delivers; a healthy run ends the outage and logs it once."""
        if ran_s < self.healthy_s:
            return
        if self.down_since is not None:
            log.info("%s: stream back after %.0f s", self.name, self.clock() - self.down_since)
        self.delay, self.down_since = self.first, None


def drain(stream, keep: collections.deque) -> None:
    """Keep the last stderr lines of a child without letting its pipe fill up."""
    for line in iter(stream.readline, b""):
        keep.append(line.decode(errors="replace").strip())
    stream.close()


def last_error(lines) -> str:
    """The last stderr line, without a URL (it may carry the camera password)."""
    for line in reversed(list(lines)):
        if line:
            return " ".join(w for w in line.split() if "://" not in w)[:200]
    return ""


# Corners in source-frame fractions, clockwise from the top-left of the
# playing field: top-left, top-right, bottom-right, bottom-left. "Top" is
# the goal end at y=0 of the warped frame.
DEFAULT_CORNERS = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]]


def load_calibration(path: str) -> dict:
    try:
        with open(path) as f:
            data = json.load(f)
        validate_corners(data["corners"])
        return data
    except (OSError, ValueError, KeyError, TypeError):
        return {"corners": DEFAULT_CORNERS, "top_goal_team": "red"}


def save_calibration(path: str, data: dict) -> None:
    validate_corners(data["corners"])
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def validate_corners(corners) -> None:
    if not isinstance(corners, list) or len(corners) != 4:
        raise ValueError("need 4 corners")
    for c in corners:
        if not (isinstance(c, list) and len(c) == 2):
            raise ValueError("corner must be [x, y]")
        for v in c:
            if not isinstance(v, (int, float)) or not -0.5 <= v <= 1.5:
                raise ValueError("corner out of range")


def warp_filter(corners, width: int, height: int, fps: int) -> str:
    """Scale down first (cheap), then warp the field onto width x height."""
    (tlx, tly), (trx, try_), (brx, bry), (blx, bly) = corners

    def e(v: float, dim: str) -> str:
        return f"{float(v):.4f}*{dim}"

    # perspective: x0y0 top-left, x1y1 top-right, x2y2 bottom-left, x3y3 bottom-right
    persp = (
        f"perspective=x0={e(tlx, 'W')}:y0={e(tly, 'H')}:x1={e(trx, 'W')}:y1={e(try_, 'H')}"
        f":x2={e(blx, 'W')}:y2={e(bly, 'H')}:x3={e(brx, 'W')}:y3={e(bry, 'H')}:sense=source"
    )
    return f"fps={fps},scale=640:-2,{persp},scale={width}:{height},format=gbrp"


def analysis_cmd(url: str, corners, width: int, height: int, fps: int) -> list[str]:
    return [
        "ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error",
        "-fflags", "nobuffer", "-flags", "low_delay",
        *RTSP_IN, "-i", url,
        "-an", "-vf", warp_filter(corners, width, height, fps),
        "-f", "rawvideo", "-pix_fmt", "gbrp", "pipe:1",
    ]


def ffmpeg_stuck(now: float, last_frame: float, started: float, stall_s: float, connect_s: float) -> bool:
    """True when frames stopped for stall_s, or none came connect_s after start."""
    if last_frame > started:
        return now - last_frame > stall_s
    return now - started > connect_s


class Analyzer(threading.Thread):
    def __init__(self, url, match, calib_path, width=120, height=200, fps=25, white_level=225):
        super().__init__(daemon=True, name="analyzer")
        # Fallback for calibration.json's "white_level"; the right value follows the
        # camera's exposure (a short shutter makes the ball grey, not white).
        self.white_level = white_level
        self.url = url
        self.match = match
        self.calib_path = calib_path
        self.w, self.h, self.fps = width, height, fps
        self.proc: subprocess.Popen | None = None
        self._restart = threading.Event()
        self.started_at = 0.0
        self.watchdog = threading.Thread(target=self._watchdog, daemon=True, name="analyzer-watchdog")

    def restart(self) -> None:
        self._restart.set()
        p = self.proc
        if p and p.poll() is None:
            p.kill()

    def _watchdog(self) -> None:
        """Kill an ffmpeg that stopped sending frames, or never sent one (read() would block forever)."""
        while True:
            time.sleep(WATCHDOG_S)
            p = self.proc
            if not p or p.poll() is not None:
                continue
            now, last = time.time(), self.match.last_frame_at
            if ffmpeg_stuck(now, last, self.started_at, STALL_S, CONNECT_S):
                log.info("no frame from analysis ffmpeg (last %.0f s ago), killing it", now - max(last, self.started_at))
                self.match.last_frame_at = 0.0
                p.kill()

    def run(self) -> None:
        self.watchdog.start()
        size = self.w * self.h * 3
        backoff = Backoff("analysis ffmpeg")
        while True:
            self._restart.clear()
            calib = load_calibration(self.calib_path)
            self.match.s.top_goal_team = calib.get("top_goal_team", self.match.s.top_goal_team)
            det = BallDetector(self.w, self.h, white_level=int(calib.get("white_level", self.white_level)))
            self.match.picture_lost()
            cmd = analysis_cmd(self.url, calib["corners"], self.w, self.h, self.fps)
            if backoff.down_since is None:
                log.info("analysis ffmpeg starting (%dx%d @ %d fps)", self.w, self.h, self.fps)
            self.started_at = time.time()
            self.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL)
            errors: collections.deque = collections.deque(maxlen=3)
            threading.Thread(target=drain, args=(self.proc.stderr, errors), daemon=True, name="analysis-stderr").start()
            first = 0.0  # time of the first frame; the status changes only once one arrives
            prev = None
            frames, t0 = 0, time.time()
            out = self.proc.stdout
            while not self._restart.is_set():
                buf = out.read(size)
                if len(buf) < size:
                    break
                t = time.time()
                first = first or t
                blob = det.detect(buf, prev)
                if blob is None:
                    pos = None
                    prev = None
                else:
                    prev = (blob.x, blob.y)
                    pos = (blob.x / (self.w - 1), blob.y / (self.h - 1))
                self.match.frame(t, pos)
                self.match.last_frame_at = t
                self.match.status = "live" if det.static.ready else "learning"
                frames += 1
                if t - t0 >= 2:
                    self.match.fps = frames / (t - t0)
                    frames, t0 = 0, t
                    backoff.running(t - first)
            if self.proc.poll() is None:
                self.proc.kill()
            self.proc.wait()
            if not self._restart.is_set():
                self.match.status = "idle"
                self.match.fps = 0.0
                time.sleep(backoff.ended(time.time() - first if first else 0.0, self.proc.returncode, last_error(errors)))


def video_codec(path: str) -> str:
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name",
         "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True, timeout=20, stdin=subprocess.DEVNULL,
    )
    return r.stdout.strip()


def codec_tag(codec: str) -> list[str]:
    """Safari (iPhone) plays HEVC in mp4 only with the hvc1 tag."""
    return ["-tag:v", "hvc1"] if codec == "hevc" else []


class Clipper:
    """Keeps 2 s stream-copy segments and cuts ~6 s goal clips from them."""

    def __init__(self, url, data_dir, store, seg_s=2, keep=6):
        self.url = url
        self.seg_dir = os.path.join(data_dir, "seg")
        self.clip_dir = os.path.join(data_dir, "clips")
        os.makedirs(self.seg_dir, exist_ok=True)
        os.makedirs(self.clip_dir, exist_ok=True)
        self.store = store
        self.seg_s = seg_s
        self.keep = keep
        self.q: queue.Queue = queue.Queue()
        self.threads = [
            threading.Thread(target=self._record, daemon=True, name="clip-rec"),
            threading.Thread(target=self._cut, daemon=True, name="clip-cut"),
        ]

    def start(self) -> None:
        for t in self.threads:
            t.start()

    def request(self, event_id: int, t_lost: float, goal: dict) -> None:
        self.q.put((event_id, t_lost, goal))

    def _record(self) -> None:
        pattern = os.path.join(self.seg_dir, "s%02d.ts")
        cmd = [
            "ffmpeg", "-hide_banner", "-nostats", "-loglevel", "error",
            *RTSP_IN, "-i", self.url, "-an", "-c:v", "copy",
            "-f", "segment", "-segment_time", str(self.seg_s), "-segment_wrap", str(self.keep),
            "-reset_timestamps", "1", pattern,
        ]
        backoff = Backoff("clip recorder")
        while True:
            started = time.time()
            proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            errors: collections.deque = collections.deque(maxlen=3)
            threading.Thread(target=drain, args=(proc.stderr, errors), daemon=True, name="clip-stderr").start()
            while True:
                try:
                    rc = proc.wait(timeout=5)
                    break
                except subprocess.TimeoutExpired:
                    backoff.running(self.recorded_s(started))
            time.sleep(backoff.ended(self.recorded_s(started), rc, last_error(errors)))

    def recorded_s(self, started: float) -> float:
        """How long the recorder that began at `started` has delivered: up to its newest segment."""
        times = [os.path.getmtime(p) for p in glob.glob(os.path.join(self.seg_dir, "s*.ts"))]
        return max(max(times, default=0.0) - started, 0.0)

    def _cut(self) -> None:
        while True:
            event_id, t_lost, goal = self.q.get()
            wait = t_lost + 2 * self.seg_s + 1 - time.time()
            if wait > 0:
                time.sleep(wait)
            try:
                rel = self.cut(event_id, t_lost)
            except Exception:  # noqa: BLE001 - a failed clip must not stop the next one
                log.exception("clip for event %s failed", event_id)
                continue
            if rel:
                goal["clip"] = rel
                self.store.set_clip(event_id, rel)

    def pick_segments(self, t_lost: float) -> list[str]:
        segs = [(os.path.getmtime(p), p) for p in glob.glob(os.path.join(self.seg_dir, "s*.ts"))]
        segs.sort()
        if len(segs) > 1:
            segs = segs[:-1]  # the newest one is still being written
        # a segment's mtime is its end; keep those ending from 4 s before to 2 s after
        return [p for (m, p) in segs if t_lost - 4 <= m <= t_lost + 2 + self.seg_s]

    def cut(self, event_id: int, t_lost: float) -> str | None:
        parts = self.pick_segments(t_lost)
        if not parts:
            log.warning("no segments for event %s", event_id)
            return None
        name = f"goal-{int(event_id)}.mp4"
        out = os.path.join(self.clip_dir, name)
        listing = os.path.join(self.clip_dir, f".list-{int(event_id)}.txt")
        with open(listing, "w") as f:
            for p in parts:
                f.write(f"file '{p}'\n")
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0",
             "-i", listing, "-c", "copy", *codec_tag(video_codec(parts[0])), "-movflags", "+faststart", out],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )
        os.remove(listing)
        return f"/clips/{name}"
