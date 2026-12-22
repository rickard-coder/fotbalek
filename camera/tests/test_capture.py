import os
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

from foosball.capture import (
    CONNECT_S, DEFAULT_CORNERS, RETRY_CAP_S, WATCHDOG_S, Analyzer, Backoff, Clipper,
    analysis_cmd, last_error, load_calibration, save_calibration, warp_filter,
)
from foosball.game import Match, Settings
from foosball.store import Store
from foosball.vision import BallDetector


class CaptureTest(unittest.TestCase):
    def test_warp_filter(self):
        f = warp_filter([[0.1, 0.2], [0.9, 0.2], [0.8, 1.0], [0.2, 1.0]], 120, 200, 25)
        self.assertIn("x0=0.1000*W:y0=0.2000*H:x1=0.9000*W", f)
        # bottom-left is x2/y2 for ffmpeg, bottom-right x3/y3
        self.assertIn("x2=0.2000*W:y2=1.0000*H:x3=0.8000*W:y3=1.0000*H", f)
        self.assertTrue(f.endswith("scale=120:200,format=gbrp"))

    def test_cmd_has_no_shell(self):
        cmd = analysis_cmd("rtsp://go2rtc:8554/foos", DEFAULT_CORNERS, 120, 200, 25)
        self.assertEqual(cmd[0], "ffmpeg")
        self.assertIn("rtsp://go2rtc:8554/foos", cmd)

    def test_calibration_roundtrip_and_fallback(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "c.json")
            self.assertEqual(load_calibration(p)["corners"], DEFAULT_CORNERS)
            save_calibration(p, {"corners": [[0, 0], [1, 0], [1, 1], [0, 1]], "top_goal_team": "black"})
            self.assertEqual(load_calibration(p)["top_goal_team"], "black")
            with self.assertRaises(ValueError):
                save_calibration(p, {"corners": [[0, 0]]})
            with self.assertRaises(ValueError):
                save_calibration(p, {"corners": [[0, 0], [1, 0], [1, 1], ["x", 1]]})


class CodecTagTest(unittest.TestCase):
    def test_hevc_gets_hvc1(self):
        from foosball.capture import codec_tag

        self.assertEqual(codec_tag("hevc"), ["-tag:v", "hvc1"])
        self.assertEqual(codec_tag("h264"), [])


class WatchdogTest(unittest.TestCase):
    def test_stuck_rules(self):
        from foosball.capture import ffmpeg_stuck

        self.assertFalse(ffmpeg_stuck(105, 100, 50, 10, 30))  # frames flowing
        self.assertTrue(ffmpeg_stuck(111, 100, 50, 10, 30))  # frames stopped
        self.assertFalse(ffmpeg_stuck(70, 0, 50, 10, 30))  # still connecting
        self.assertTrue(ffmpeg_stuck(81, 0, 50, 10, 30))  # never got a frame
        self.assertTrue(ffmpeg_stuck(81, 40, 50, 10, 30))  # frame only from the previous ffmpeg


class BackoffTest(unittest.TestCase):
    def test_waits_double_to_the_cap_and_reset_after_a_healthy_run(self):
        now = [0.0]
        b = Backoff("t", first=3, cap=15, healthy_s=30, clock=lambda: now[0])
        with self.assertLogs("foosball.capture", "INFO") as logs:
            waits = [b.ended(0.1, 1) for _ in range(5)]
        self.assertEqual(waits, [3, 6, 12, 15, 15])
        self.assertEqual(len(logs.output), 1)  # one line per outage, not one per attempt
        now[0] = 700
        with self.assertLogs("foosball.capture", "INFO") as logs:
            b.running(31)
            b.running(33)
        self.assertEqual(len(logs.output), 1)
        self.assertIn("stream back after 700 s", logs.output[0])
        self.assertEqual(b.ended(0.1, 1), 3)

    def test_last_error_drops_urls(self):
        line = "Error opening input file rtsp://admin:secret@host:8554/foos."
        self.assertEqual(last_error(["", line]), "Error opening input file")
        self.assertNotIn("secret", last_error([line]))

    def test_hung_connect_is_not_a_recovery(self):
        now = [0.0]
        b = Backoff("t", clock=lambda: now[0])
        with self.assertLogs("foosball.capture", "INFO") as logs:
            b.ended(0.0, 1)
            now[0] = 35.0  # the watchdog killed a connect that never sent a frame
            self.assertEqual(b.ended(0.0, -9), 6)
        self.assertEqual(len(logs.output), 1)

    def test_recorder_counts_only_segments_of_this_run(self):
        with tempfile.TemporaryDirectory() as d:
            c = Clipper("rtsp://x/y", d, None)
            self.assertEqual(c.recorded_s(1000.0), 0.0)
            p = os.path.join(c.seg_dir, "s00.ts")
            open(p, "wb").close()
            os.utime(p, (900, 900))  # left over from before the outage
            self.assertEqual(c.recorded_s(1000.0), 0.0)
            os.utime(p, (1040, 1040))
            self.assertEqual(c.recorded_s(1000.0), 40.0)


class CameraOffTest(unittest.TestCase):
    """The camera is switched off while nobody plays and comes back for a game."""

    def analyzer(self, cmd):
        match = Match(Store(":memory:"), Settings())
        a = Analyzer("rtsp://x/y", match, "/nonexistent/calibration.json", width=40, height=60)
        patch = mock.patch("foosball.capture.analysis_cmd", return_value=cmd)
        patch.start()
        self.addCleanup(patch.stop)
        return a, match

    def test_run_without_frames_is_idle(self):
        a, match = self.analyzer([sys.executable, "-c", "import time; time.sleep(0.2)"])
        with mock.patch.object(Backoff, "ended", side_effect=SystemExit) as ended:
            with self.assertRaises(SystemExit):
                a.run()
        self.assertEqual(match.current_status(), "idle")
        self.assertEqual(ended.call_args.args[0], 0.0)  # connect time is not a healthy run

    def test_new_run_forgets_the_ball(self):
        a, match = self.analyzer([sys.executable, "-c", ""])
        match.frame(1000.0, (0.5, 0.09))
        with mock.patch.object(Backoff, "ended", side_effect=SystemExit), self.assertRaises(SystemExit):
            a.run()
        self.assertIsNone(match.tracker.last_pos)

    def test_picture_returns_by_itself(self):
        with tempfile.TemporaryDirectory() as d:
            on = os.path.join(d, "camera-on")
            script = (
                "import os, sys, time\n"
                f"if not os.path.exists({on!r}): sys.exit(1)\n"
                "for _ in range(200): sys.stdout.buffer.write(bytes(40 * 60 * 3))\n"
                "sys.stdout.buffer.flush(); time.sleep(60)\n"
            )
            a, match = self.analyzer([sys.executable, "-c", script])
            real, attempts, done = Backoff.ended, [], threading.Event()

            def ended(b, *args):
                if done.is_set():
                    raise SystemExit  # ends the analyzer thread quietly
                attempts.append(args)
                return real(b, *args)

            with mock.patch.object(Backoff, "ended", ended):
                a.start()
                self.assertTrue(self.wait(lambda: attempts, 20))
                self.assertEqual(match.current_status(), "idle")
                open(on, "w").close()
                back = self.wait(lambda: match.current_status() == "live", 60)
                done.set()
                a.proc.kill()
                a.join(20)
            self.assertTrue(back)
            self.assertFalse(a.is_alive())

    def test_worst_case_reconnect_fits_in_a_minute(self):
        det = BallDetector(40, 60)
        frames = 0
        while not det.static.ready:
            det.detect(bytes(40 * 60 * 3))
            frames += 1
        connect_s = 8.0  # camera login and the first key frame
        worst = CONNECT_S + WATCHDOG_S + RETRY_CAP_S + connect_s + frames / 25
        self.assertLess(worst, 60)

    @staticmethod
    def wait(ready, limit_s):
        end = time.monotonic() + limit_s
        while time.monotonic() < end:
            if ready():
                return True
            time.sleep(0.05)
        return False


if __name__ == "__main__":
    unittest.main()
