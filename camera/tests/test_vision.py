import unittest

from foosball.vision import BallDetector, components

W, H = 40, 60


def frame(white=(), level=230):
    """gbrp frame, dark green field, given pixels white."""
    g = bytearray([120] * (W * H))
    b = bytearray([40] * (W * H))
    r = bytearray([40] * (W * H))
    for x, y in white:
        i = y * W + x
        g[i] = b[i] = r[i] = level
    return bytes(g + b + r)


def ball(cx, cy):
    return [(cx + dx, cy + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]


LINE = [(x, 30) for x in range(W)]  # a static white line


class DetectorTest(unittest.TestCase):
    def learnt(self):
        d = BallDetector(W, H, max_dim=6)
        for _ in range(d.static.warmup * 5):
            d.detect(frame(LINE))
        self.assertTrue(d.static.ready)
        return d

    def test_static_line_is_ignored(self):
        d = self.learnt()
        self.assertIsNone(d.detect(frame(LINE)))

    def test_ball_found_at_centroid(self):
        d = self.learnt()
        blob = d.detect(frame(LINE + ball(10, 10)))
        self.assertIsNotNone(blob)
        self.assertAlmostEqual(blob.x, 10)
        self.assertAlmostEqual(blob.y, 10)

    def test_big_blob_rejected(self):
        d = self.learnt()
        hand = [(x, y) for x in range(5, 20) for y in range(5, 20)]
        self.assertIsNone(d.detect(frame(LINE + hand)))

    def test_grey_not_white(self):
        d = self.learnt()
        self.assertIsNone(d.detect(frame(LINE + ball(10, 10), level=150)))

    def test_prefers_blob_near_previous(self):
        d = self.learnt()
        blob = d.detect(frame(LINE + ball(5, 5) + ball(30, 50)), prev=(29, 49))
        self.assertAlmostEqual(blob.x, 30)

    def test_thin_sliver_rejected(self):
        # a 1-px edge of a line flickering white is not the ball
        d = self.learnt()
        self.assertIsNone(d.detect(frame(LINE + [(10, y) for y in range(5, 10)])))

    def test_sparse_blob_rejected(self):
        d = self.learnt()
        diagonal = [(10 + i, 10 + i) for i in range(5)]
        self.assertIsNone(d.detect(frame(LINE + diagonal)))

    def test_wall_strip_rejected(self):
        # the side wall at the warp edge flickers white in a thin vertical strip
        d = self.learnt()
        strip = [(x, y) for x in (0, 1) for y in range(10, 22)]
        self.assertIsNone(d.detect(frame(LINE + strip)))

    def test_far_previous_does_not_trap_the_pick(self):
        d = self.learnt()
        small_far = [(5, 50), (6, 50), (5, 51), (6, 51)]
        blob = d.detect(frame(LINE + small_far + ball(30, 10)), prev=(38, 58))
        self.assertAlmostEqual(blob.x, 30)  # prev is 40+ px from both; the bigger one wins

    def test_goalie_bumper_ignored_but_goal_mouth_kept(self):
        d = self.learnt()
        self.assertIsNone(d.detect(frame(LINE + ball(3 + 1, 2))))  # bumper beside the wall
        blob = d.detect(frame(LINE + ball(20, 2)))  # in front of the goal
        self.assertIsNotNone(blob)

    def test_ball_lying_still_stays_visible(self):
        # a ball resting for 28 s (700 frames) must not be learnt as static; the old
        # mask (120 samples, 60 %) hid it after ~24 s
        d = self.learnt()
        still = frame(LINE + ball(10, 10))
        for _ in range(700):
            blob = d.detect(still)
        self.assertIsNotNone(blob)
        self.assertAlmostEqual(blob.x, 10)

    def test_wrong_frame_size(self):
        d = BallDetector(W, H)
        with self.assertRaises(ValueError):
            d.detect(b"\x00" * 10)


class ComponentsTest(unittest.TestCase):
    def test_no_wrap_across_rows(self):
        # pixel at the end of row 0 and start of row 1 are not neighbours
        comps = components([W - 1, W], W)
        self.assertEqual(len(comps), 2)

    def test_diagonal_connected(self):
        self.assertEqual(len(components([0, W + 1], W)), 1)


if __name__ == "__main__":
    unittest.main()


class WarmupTest(unittest.TestCase):
    def test_ball_resting_during_warmup_is_found_once_it_moved(self):
        d = BallDetector(W, H, max_dim=6)
        for _ in range(d.static.warmup * 5):  # the ball rests through the whole warm-up
            d.detect(frame(LINE + ball(10, 10)))
        self.assertTrue(d.static.ready)
        for _ in range(d.static.warmup * 5 * 2):  # then the ball is elsewhere (off the table)
            d.detect(frame(LINE))
        blob = d.detect(frame(LINE + ball(10, 10)))
        self.assertIsNotNone(blob)  # long before the first full rebuild after `window` samples
        self.assertAlmostEqual(blob.x, 10)
