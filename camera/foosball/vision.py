"""Ball detection on small top-down frames, standard library only.

ffmpeg hands us the table already warped to a W x H rectangle (y runs along
the table, from the "top" goal at y=0 to the "bottom" goal at y=H-1) as
planar GBR bytes. The ball is white; so are the pitch lines, but they do not
move, so pixels that are white most of the time are learnt as static and
masked out.

Per-pixel work happens in C: bytes.translate thresholds a plane into 0/1
bytes, int.from_bytes turns that into one big integer, and bitwise AND/ANDNOT
combine planes and masks. Python only loops over the few pixels left.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

_ONE = re.compile(b"\x01")


def threshold_table(level: int) -> bytes:
    """Translate table mapping bytes >= level to 0x01 and the rest to 0x00."""
    return bytes(1 if i >= level else 0 for i in range(256))


@dataclass(frozen=True)
class Blob:
    x: float  # centroid, pixels
    y: float
    size: int


class StaticMask:
    """Learns which pixels are white most of the time (lines, reflections)."""

    # Measured on our table: with window 120 / ratio 0.6 (about 15 s of
    # stillness at one sample per 5 frames) a ball lying still was learnt as static and
    # hidden, and the detector picked 1-px slivers along the lines instead. A slow mask
    # (white in 90 % of 2 min) still learns lines and resting bumpers, not a paused ball.
    def __init__(self, n_pixels: int, window: int = 600, ratio: float = 0.9, warmup: int = 30):
        self.n = n_pixels
        self.window = window
        self.ratio = ratio
        self.warmup = warmup
        self._counts: dict[int, int] = {}
        self._samples = 0
        self._next_early = warmup
        self.mask = 0  # int bitmap over the frame bytes (one byte = one pixel)
        self.ready = False

    def add(self, white_positions: list[int], width: int) -> None:
        counts = self._counts
        for p in white_positions:
            counts[p] = counts.get(p, 0) + 1
        self._samples += 1
        if self._samples >= self.window:
            self._rebuild(width)
        elif self._samples >= self._next_early:
            # Early masks over the first window keep their counts, so a ball that rested
            # during warm-up drops out of the mask once it has moved, not
            # only at the first full rebuild after `window` samples.
            self._rebuild(width, reset=False)
            self._next_early += self.warmup

    def _rebuild(self, width: int, reset: bool = True) -> None:
        need = self.ratio * self._samples
        static = {p for p, c in self._counts.items() if c >= need}
        dilated: set[int] = set()
        for p in static:
            x = p % width
            for dy in (-width, 0, width):
                q = p + dy
                dilated.add(q)
                if x > 0:
                    dilated.add(q - 1)
                if x < width - 1:
                    dilated.add(q + 1)
        buf = bytearray(self.n)
        for p in dilated:
            if 0 <= p < self.n:
                buf[p] = 1
        self.mask = int.from_bytes(buf, "big")
        self.ready = True
        if reset:
            self._counts = {}
            self._samples = 0
            self._next_early = self.window + 1  # after the first window, full rebuilds only


class BallDetector:
    def __init__(
        self,
        width: int,
        height: int,
        white_level: int = 225,
        min_px: int = 3,
        max_px: int = 120,
        max_dim: int = 14,
        max_white_px: int = 3000,
        min_dim: int = 2,
        min_fill: float = 0.45,
        max_aspect: float = 2.5,
        edge_px: float = 3.0,
        bumper_y: float = 0.08,
        bumper_x: float = 0.18,
        track_px: float = 30.0,
    ):
        self.w = width
        self.h = height
        self.n = width * height
        self.table = threshold_table(white_level)
        self.min_px = min_px
        self.max_px = max_px
        self.max_dim = max_dim
        self.max_white_px = max_white_px
        self.min_dim = min_dim  # the ball is ~5 px across; 1-px slivers are line edges
        self.min_fill = min_fill  # share of the bounding box that is white (a round blob)
        self.max_aspect = max_aspect  # line pieces and the side-wall strip are long and thin
        self.edge_px = edge_px  # a centroid this close to the side walls is the wall, not the ball
        self.track_px = track_px  # prefer the blob nearest the last ball only within this radius
        # The goalie rods carry white bumpers next to the side walls; they move with the
        # rod, so the static mask never learns them. Ignore the goalie-rod strip
        # (y within bumper_y of either end) outside the middle band |x - 0.5| <= bumper_x,
        # which is just wider than the goal mouth; measured bumpers sit at x 0.28 and 0.92.
        self.bumper_y = bumper_y * height
        self.bumper_x = bumper_x * width
        self.static = StaticMask(self.n)
        self._frame_no = 0

    def white_bits(self, frame: bytes) -> int:
        """AND of the three thresholded planes (gbrp: G, B, R planes)."""
        n = self.n
        if len(frame) != 3 * n:
            raise ValueError(f"frame has {len(frame)} bytes, expected {3 * n}")
        t = self.table
        g = int.from_bytes(frame[0:n].translate(t), "big")
        b = int.from_bytes(frame[n : 2 * n].translate(t), "big")
        r = int.from_bytes(frame[2 * n : 3 * n].translate(t), "big")
        return g & b & r

    def positions(self, bits: int) -> list[int]:
        if not bits:
            return []
        raw = bits.to_bytes(self.n, "big")
        return [m.start() for m in _ONE.finditer(raw)]

    def detect(self, frame: bytes, prev: tuple[float, float] | None = None) -> Blob | None:
        bits = self.white_bits(frame)
        self._frame_no += 1
        if self._frame_no % 5 == 0:
            self.static.add(self.positions(bits), self.w)
        if not self.static.ready:
            return None
        moving = bits & ~self.static.mask
        pos = self.positions(moving)
        if not pos or len(pos) > self.max_white_px:
            return None
        return self.pick(components(pos, self.w), prev)

    def pick(self, comps: list[list[int]], prev: tuple[float, float] | None) -> Blob | None:
        w = self.w
        best: Blob | None = None
        best_score = None
        for comp in comps:
            if not self.min_px <= len(comp) <= self.max_px:
                continue
            xs = [p % w for p in comp]
            ys = [p // w for p in comp]
            bw, bh = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
            if bw > self.max_dim or bh > self.max_dim:
                continue
            if min(bw, bh) < self.min_dim or len(comp) < self.min_fill * bw * bh:
                continue
            if max(bw, bh) > self.max_aspect * min(bw, bh):
                continue
            blob = Blob(sum(xs) / len(xs), sum(ys) / len(ys), len(comp))
            if not self.edge_px <= blob.x <= w - 1 - self.edge_px:
                continue
            on_goalie_rod = blob.y < self.bumper_y or blob.y > self.h - 1 - self.bumper_y
            if on_goalie_rod and abs(blob.x - (w - 1) / 2) > self.bumper_x:
                continue
            # Nearest to the last ball wins, but only close by: an
            # unbounded "nearest" stuck to a wall reflection for minutes while the ball
            # lay elsewhere. Outside the radius the biggest blob wins.
            d2 = (blob.x - prev[0]) ** 2 + (blob.y - prev[1]) ** 2 if prev is not None else None
            if d2 is not None and d2 <= self.track_px**2:
                score = d2 - 1e6
            else:
                score = -blob.size
            if best_score is None or score < best_score:
                best, best_score = blob, score
        return best


def components(positions: list[int], width: int) -> list[list[int]]:
    """8-connected components of the given pixel indices."""
    left = set(positions)
    out: list[list[int]] = []
    while left:
        seed = left.pop()
        comp = [seed]
        stack = [seed]
        while stack:
            p = stack.pop()
            x = p % width
            for dy in (-width, 0, width):
                for dx in (-1, 0, 1):
                    if dx == -1 and x == 0 or dx == 1 and x == width - 1:
                        continue
                    q = p + dy + dx
                    if q in left:
                        left.remove(q)
                        comp.append(q)
                        stack.append(q)
        out.append(comp)
    return out
