import unittest

from foosball.game import Match, Settings, Tracker
from foosball.store import Store


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def feed(match, clock, path, dt=0.04):
    for pos in path:
        clock.t += dt
        match.frame(clock.t, pos)


class TrackerTest(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.store = Store(":memory:")
        self.m = Match(self.store, Settings(top_goal_team="red"), clock=self.clock)
        self.m.start(["Ana", "Bob"], ["Cyril"], target=2)

    def test_goal_in_top_goal_scores_for_black(self):
        shot = [(0.5, 0.5 - i * 0.04) for i in range(12)]  # toward y=0
        feed(self.m, self.clock, shot)
        feed(self.m, self.clock, [None] * 40)  # 1.6 s gone
        g = self.m.game
        self.assertEqual(g.score, {"red": 0, "black": 1})
        self.assertGreater(g.goals[-1]["speed_ms"], 1.0)
        self.assertTrue(g.goals[-1]["auto"])

    def test_goal_in_bottom_goal_scores_for_red(self):
        feed(self.m, self.clock, [(0.5, 0.5 + i * 0.04) for i in range(12)])
        feed(self.m, self.clock, [None] * 40)
        self.assertEqual(self.m.game.score, {"red": 1, "black": 0})

    def test_ball_lost_midfield_is_no_goal(self):
        feed(self.m, self.clock, [(0.5, 0.5)] * 10 + [None] * 100)
        self.assertEqual(self.m.game.score, {"red": 0, "black": 0})

    def test_ball_lost_in_corner_is_no_goal(self):
        feed(self.m, self.clock, [(0.05, 0.02)] * 5 + [None] * 100)
        self.assertEqual(self.m.game.score, {"red": 0, "black": 0})

    def test_one_goal_per_disappearance(self):
        feed(self.m, self.clock, [(0.5, 0.03)] * 3 + [None] * 200)
        self.assertEqual(sum(self.m.game.score.values()), 1)

    def test_rearms_after_ball_back_in_play(self):
        feed(self.m, self.clock, [(0.5, 0.03)] * 3 + [None] * 40)
        feed(self.m, self.clock, [(0.5, 0.5)] * 120)  # 4.8 s in play
        feed(self.m, self.clock, [(0.5, 0.97)] * 3 + [None] * 40)
        self.assertEqual(self.m.game.score, {"red": 1, "black": 1})

    def test_game_ends_at_target(self):
        self.m.adjust("red", 1)
        self.m.adjust("red", 1)
        g = self.m.game
        self.assertIsNotNone(g.ended_at)
        self.assertEqual(g.winner, "red")
        stored = self.store.games()[0]
        self.assertEqual((stored["red_score"], stored["winner"]), (2, "red"))
        with self.assertRaises(ValueError):
            self.m.adjust("red", 1)

    def test_game_plays_on_until_a_team_leads_by_two(self):
        for team in ["red", "black", "red", "black", "red"]:
            self.m.adjust(team, 1)  # 1:0, 1:1, 2:1, 2:2, 3:2: nobody leads by 2 yet
        self.assertIsNone(self.m.game.ended_at)
        self.m.adjust("red", 1)
        self.assertEqual(self.m.game.score, {"red": 4, "black": 2})
        self.assertEqual(self.m.game.winner, "red")

    def test_minus_one_removes_goal(self):
        self.m.adjust("black", 1)
        self.m.adjust("black", -1)
        self.m.adjust("black", -1)  # never below zero
        self.assertEqual(self.m.game.score["black"], 0)
        self.assertEqual(self.m.game.goals, [])

    def test_swap_sides(self):
        self.m.swap_sides()
        feed(self.m, self.clock, [(0.5, 0.03)] * 3 + [None] * 40)
        self.assertEqual(self.m.game.score, {"red": 1, "black": 0})

    def test_noise_jump_ignored_for_speed(self):
        t = Tracker(Settings())
        t.update(0.0, (0.0, 0.0), None)
        t.update(0.04, (1.0, 1.0), None)  # 1.4 m in 40 ms = 34 m/s
        self.assertEqual(t.speed_now, 0.0)

    def test_state_and_players(self):
        feed(self.m, self.clock, [(0.3, 0.2)] * 5)
        st = self.m.state()
        self.assertEqual(st["game"]["red"], ["Ana", "Bob"])
        self.assertEqual(sum(st["game"]["heat"]), 5)
        self.assertEqual(self.store.players(), ["Ana", "Bob", "Cyril"])


class OpenSourcePatternsTest(unittest.TestCase):
    """Re-serve at the hidden end, coasting, and resting spots (see Settings in game.py)."""

    def setUp(self):
        self.clock = Clock()
        self.m = Match(Store(":memory:"), Settings(top_goal_team="red", hidden_end="bottom"), clock=self.clock)
        self.m.start(["Ana"], ["Bob"], target=10)

    def score(self):
        return self.m.game.score

    def test_reserve_counts_hidden_bottom_goal(self):
        # 0.6 m/s, too slow to coast into the mouth; lost at y 0.78.
        feed(self.m, self.clock, [(0.5, 0.5 + i * 0.02) for i in range(15)])
        feed(self.m, self.clock, [None] * 60)  # 2.4 s gone
        self.assertEqual(self.score(), {"red": 0, "black": 0})
        feed(self.m, self.clock, [(0.5, 0.5)] * 3)  # served again
        self.assertEqual(self.score(), {"red": 1, "black": 0})
        self.assertEqual(self.m.game.goals[-1]["rule"], "reserve")

    def test_reserve_too_soon_or_too_late_is_no_goal(self):
        slow = [(0.5, 0.5 + i * 0.02) for i in range(15)]
        feed(self.m, self.clock, slow + [None] * 10 + [(0.5, 0.5)] * 3)
        self.assertEqual(self.score(), {"red": 0, "black": 0})  # 0.4 s: hidden by a rod
        feed(self.m, self.clock, slow + [None] * 750 + [(0.5, 0.5)] * 3)
        self.assertEqual(self.score(), {"red": 0, "black": 0})  # 30 s: dead ball, taken out by hand

    def test_reserve_only_at_the_hidden_end(self):
        feed(self.m, self.clock, [(0.5, 0.5 - i * 0.02) for i in range(15)])  # lost at y 0.22, top end
        feed(self.m, self.clock, [None] * 60 + [(0.5, 0.5)] * 3)
        self.assertEqual(self.score(), {"red": 0, "black": 0})

    def test_coasting_fast_shot_lost_before_the_mouth(self):
        # Last seen at y 0.15, outside the mouth zone, but heading in at ~1.5 m/s.
        feed(self.m, self.clock, [(0.5, 0.5 - i * 0.05) for i in range(8)])
        feed(self.m, self.clock, [None] * 40)
        self.assertEqual(self.score(), {"red": 0, "black": 1})

    def test_slow_ball_lost_before_the_mouth_is_no_goal(self):
        feed(self.m, self.clock, [(0.5, 0.5 - i * 0.005) for i in range(70)])  # 0.15 m/s to y 0.155
        feed(self.m, self.clock, [None] * 40)
        self.assertEqual(self.score(), {"red": 0, "black": 0})

    def test_static_spot_flickering_in_the_mouth_is_no_goal(self):
        feed(self.m, self.clock, [(0.5, 0.5)] * 10)  # armed
        for _ in range(5):  # a white spot in the mouth, seen 2 s, gone 2 s, again and again
            feed(self.m, self.clock, [(0.65, 0.045)] * 50 + [None] * 50)
        self.assertEqual(self.score(), {"red": 0, "black": 0})

    def test_shot_into_a_static_spot_still_scores(self):
        feed(self.m, self.clock, [(0.65, 0.045)] * 50 + [None] * 10)  # the spot rests there
        feed(self.m, self.clock, [(0.5, 0.5)] * 10)  # play
        feed(self.m, self.clock, [(0.6, 0.4 - i * 0.12) for i in range(3)] + [(0.65, 0.045)] * 3)
        feed(self.m, self.clock, [None] * 40)
        self.assertEqual(self.score(), {"red": 0, "black": 1})

    def test_slow_roll_into_a_static_spot_is_dropped(self):
        # Known limit: within still_memory_s of a resting spot, only a shot-fast arrival
        # (arrive_min_ms) counts; a slow roll into it is taken for the spot itself.
        feed(self.m, self.clock, [(0.65, 0.045)] * 50 + [None] * 10)
        feed(self.m, self.clock, [(0.5, 0.5)] * 10)
        feed(self.m, self.clock, [(0.65, 0.2 - i * 0.005) for i in range(31)])  # 0.15 m/s
        feed(self.m, self.clock, [None] * 40)
        self.assertEqual(self.score(), {"red": 0, "black": 0})

    def test_resting_spot_elsewhere_does_not_block_a_goal(self):
        feed(self.m, self.clock, [(0.3, 0.6)] * 50)  # ball held still mid-field
        feed(self.m, self.clock, [(0.5, 0.5 - i * 0.04) for i in range(12)] + [None] * 40)
        self.assertEqual(self.score(), {"red": 0, "black": 1})


if __name__ == "__main__":
    unittest.main()


class GameRulesTest(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.m = Match(Store(":memory:"), Settings(top_goal_team="red", hidden_end="bottom"), clock=self.clock)
        self.m.start(["Ana"], ["Bob"], target=10)

    def test_half_time_uses_real_frame_interval(self):
        feed(self.m, self.clock, [(0.5, 0.25)] * 11, dt=0.1)  # 10 intervals of 0.1 s in the top half
        self.assertAlmostEqual(self.m.game.half_time["red"], 1.0, places=6)
        self.assertEqual(self.m.game.half_time["black"], 0.0)

    def test_stalled_when_frames_stop(self):
        import time

        self.m.status = "live"
        self.m.last_frame_at = time.time()
        self.assertEqual(self.m.current_status(), "live")
        self.m.last_frame_at = time.time() - 30
        self.assertEqual(self.m.current_status(), "stalled")
        self.assertEqual(self.m.state()["status"], "stalled")


class GoalRulesTest(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.m = Match(Store(":memory:"), Settings(top_goal_team="red", hidden_end="bottom"), clock=self.clock)
        self.m.start(["Ana"], ["Bob"], target=10)

    def test_new_game_forgets_a_loss_from_before_the_start(self):
        feed(self.m, self.clock, [(0.5, 0.5 + i * 0.02) for i in range(15)])  # lost at the hidden end
        feed(self.m, self.clock, [None] * 60)
        self.m.start(["Cyril"], ["Dana"], target=10)
        feed(self.m, self.clock, [(0.5, 0.5)] * 3)  # served inside the re-serve window
        self.assertEqual(self.m.game.score, {"red": 0, "black": 0})
        self.assertEqual(self.m.game.goals, [])

    def test_half_time_capped_after_a_dropout(self):
        feed(self.m, self.clock, [(0.5, 0.25)] * 11, dt=0.04)  # 10 intervals of 0.04 s
        feed(self.m, self.clock, [(0.5, 0.25)], dt=2.0)  # no frames for 2 s, then the same spot
        self.assertAlmostEqual(self.m.game.half_time["red"], 0.4 + 0.2, places=6)


class PictureLostTest(unittest.TestCase):
    """The picture drops out while the ball is near a goal and is back mid-field after."""

    def goals(self, last_y, restart, gap):
        clock, goals = Clock(), []
        m = Match(Store(":memory:"), Settings(hidden_end="bottom"), clock=clock, on_goal=goals.append)
        feed(m, clock, [(0.5, 0.5 + (last_y - 0.5) * i / 9) for i in range(10)])
        if restart:
            m.picture_lost()
        clock.t += gap
        feed(m, clock, [None] * 150)  # 6 s of learning the table
        feed(m, clock, [(0.5, 0.5)] * 10)
        return goals

    def test_no_goal_after_a_restart(self):
        for last_y in (0.09, 0.74, 0.95):
            for gap in (0.0, 4.0, 12.0):
                with self.subTest(last_y=last_y, gap=gap):
                    self.assertEqual(self.goals(last_y, True, gap), [])

    def test_no_goal_after_frames_stall(self):
        for last_y in (0.09, 0.74):
            self.assertEqual(self.goals(last_y, False, 3.0), [])

    def test_the_same_shots_score_with_the_picture_on(self):
        for last_y in (0.09, 0.74):
            self.assertEqual(len(self.goals(last_y, False, 0.0)), 1)

    def test_goal_before_the_loss_is_not_counted_again(self):
        clock, goals = Clock(), []
        m = Match(Store(":memory:"), Settings(), clock=clock, on_goal=goals.append)
        feed(m, clock, [(0.5, 0.03)] * 3 + [None] * 40)
        m.picture_lost()
        feed(m, clock, [(0.5, 0.03)] * 3 + [None] * 40)  # the ball is taken out of the goal
        self.assertEqual(len(goals), 1)
