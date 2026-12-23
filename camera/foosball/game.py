"""Game state: goal detection, shot speed, possession, heatmap, score.

Coordinates are normalised: x in 0..1 across the table, y in 0..1 along it,
y=0 at the "top" goal (the first two corners clicked in calibration).
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from dataclasses import dataclass, field

TEAMS = ("red", "black")
WIN_BY = 2  # a game is won by 2 clear goals once a team reaches its target


def other(team: str) -> str:
    return "black" if team == "red" else "red"


@dataclass
class Settings:
    field_w_m: float = 0.64  # across the table: Garlando F-20 Long playing area 117 x 64 cm (FIELD_W_M)
    field_l_m: float = 1.17  # goal to goal (FIELD_L_M)
    # Goal-mouth zone where a vanishing ball counts as a goal. The opening measures
    # 0.34 of the width, but the camera films from the side and the
    # ball sits 3.5 cm above the pitch, so it was last seen up to 0.21 off centre and
    # 0.07-0.10 deep in real goals; replaying the first recorded game, 0.17/0.07 found
    # 1 of 3 top-goal goals, 0.22/0.10 all 3.
    goal_half_width: float = 0.22  # of the field width, from the centre line
    goal_zone: float = 0.10  # depth of the goal-mouth zone, of the length
    goal_missing_s: float = 1.2  # ball gone this long after the goal mouth = goal
    goal_cooldown_s: float = 4.0
    # Coasting: a ball last seen moving towards a goal counts as entering the mouth if
    # its straight path crosses that goal line inside the mouth within coast_s.
    coast_s: float = 0.25
    coast_min_ms: float = 1.0  # slower balls are not projected
    # A ball that vanishes within still_m of a spot where something rested (most
    # sightings of a still_s window) in the last still_memory_s is not a goal: in the
    # second recorded game a static white spot flickered in the top mouth.
    still_s: float = 1.0
    still_m: float = 0.02
    still_memory_s: float = 60.0  # how long a spot where something rested stays suspect
    # ...unless the ball just came there from up the field (arrive_dy) at a shot's speed.
    arrive_s: float = 0.5
    arrive_dy: float = 0.15
    arrive_min_ms: float = 2.0
    # The goal the camera cannot see ("bottom", "top" or "" for none, HIDDEN_END), because
    # the end wall hides it from a camera at the side. A ball lost in its last third that
    # reappears near the centre line after reserve_min_s was served again, so it went in.
    hidden_end: str = ""
    reserve_zone: float = 0.33
    reserve_band: float = 0.2
    reserve_min_s: float = 1.5
    reserve_max_s: float = 20.0  # longer is a dead ball or a hand, not a re-serve
    # No frames for this long: nobody saw where the ball went, so its past is forgotten.
    blind_s: float = 1.0
    max_speed_ms: float = 15.0  # faster jumps are detection noise
    top_goal_team: str = "red"  # who defends the goal at y=0
    heat_cols: int = 10
    heat_rows: int = 16


@dataclass
class Game:
    id: int
    red: list[str]
    black: list[str]
    target: int
    started_at: float
    score: dict[str, int] = field(default_factory=lambda: {"red": 0, "black": 0})
    ended_at: float | None = None
    winner: str | None = None
    max_speed_ms: float = 0.0
    half_time: dict[str, float] = field(default_factory=lambda: {"red": 0.0, "black": 0.0})
    heat: list[int] = field(default_factory=list)
    goals: list[dict] = field(default_factory=list)


class Tracker:
    """Feeds on (time, position-or-None) and decides when a goal happened."""

    def __init__(self, settings: Settings, on_goal=None):
        self.s = settings
        self.on_goal = on_goal  # callable(team_scoring: str, info: dict)
        self.last_pos: tuple[float, float] | None = None
        self.last_seen: float | None = None
        self.prev_sample: tuple[float, float, float] | None = None  # t, x, y
        self.speeds: deque[tuple[float, float]] = deque()  # (t, m/s)
        self.goal_armed = True
        self.last_goal_t = -1e9
        self.ball: tuple[float, float] | None = None
        self.speed_now = 0.0
        self.last_t: float | None = None
        self.recent: deque[tuple[float, float, float]] = deque()  # (t, x, y), last 0.2 s
        self.history: deque[tuple[float, float, float]] = deque()  # (t, x, y), last still_s
        self.still_spots: list[tuple[float, tuple[float, float]]] = []  # (last still at, pos)
        self.loss: dict | None = None  # how the last sighting ended, worked out once

    def forget_ball(self) -> None:
        """Forget where the ball was, so its disappearance cannot score.

        Resting spots stay: they belong to the table. So does the cooldown of the last goal."""
        self.last_pos = None
        self.last_seen = None
        self.prev_sample = None
        self.loss = None
        self.recent.clear()
        self.history.clear()
        self.speeds.clear()
        self.speed_now = 0.0

    def new_game(self) -> None:
        """A loss before the start cannot score in the new game."""
        self.forget_ball()
        self.last_t = None
        self.goal_armed = True
        self.last_goal_t = -1e9

    def defender_of(self, top: bool) -> str:
        return self.s.top_goal_team if top else other(self.s.top_goal_team)

    def in_goal_mouth(self, pos: tuple[float, float]) -> str | None:
        x, y = pos
        if abs(x - 0.5) > self.s.goal_half_width:
            return None
        if y <= self.s.goal_zone:
            return "top"
        if y >= 1 - self.s.goal_zone:
            return "bottom"
        return None

    def velocity(self) -> tuple[float, float] | None:
        """Normalised units per second over the last 0.2 s of sightings."""
        if len(self.recent) < 2:
            return None
        (t0, x0, y0), (t1, x1, y1) = self.recent[0], self.recent[-1]
        if t1 - t0 < 0.03:
            return None
        return (x1 - x0) / (t1 - t0), (y1 - y0) / (t1 - t0)

    def coasted_mouth(self, pos: tuple[float, float], vel: tuple[float, float] | None) -> str | None:
        """The goal whose mouth the ball's straight path crosses within coast_s, if any."""
        s = self.s
        if vel is None:
            return None
        vx, vy = vel
        if math.hypot(vx * s.field_w_m, vy * s.field_l_m) < s.coast_min_ms or vy == 0:
            return None
        line = 0.0 if vy < 0 else 1.0
        dt = (line - pos[1]) / vy
        if not 0 <= dt <= s.coast_s:
            return None
        if abs(pos[0] + vx * dt - 0.5) > s.goal_half_width:
            return None
        return "top" if line == 0.0 else "bottom"

    def _near(self, a: tuple[float, float], b: tuple[float, float]) -> bool:
        s = self.s
        return math.hypot((a[0] - b[0]) * s.field_w_m, (a[1] - b[1]) * s.field_l_m) <= s.still_m

    def _still_now(self, t: float, pos: tuple[float, float]) -> bool:
        """Most sightings of the last still_s sat at pos (counted over all sightings, so a
        white spot that flickers and alternates with other blobs still counts)."""
        pts = [p for p in self.history if t - p[0] <= self.s.still_s]
        if len(pts) < 5 or t - pts[0][0] < 0.6 * self.s.still_s:
            return False
        return sum(1 for _, x, y in pts if self._near((x, y), pos)) >= 0.7 * len(pts)

    def arrived_fast(self) -> bool:
        """The ball came to where it vanished from up the field, shot-fast, within
        arrive_s: a shot into the mouth, even if a static spot sits right there."""
        s, pos = self.s, self.last_pos
        for t, x, y in reversed(self.history):
            if self.last_seen - t > s.arrive_s:
                break
            if self._near((x, y), pos):
                continue
            first_near = min((pt for pt, px, py in self.history if pt > t and self._near((px, py), pos)), default=self.last_seen)
            d = math.hypot((x - pos[0]) * s.field_w_m, (y - pos[1]) * s.field_l_m)
            if abs(y - pos[1]) >= s.arrive_dy and d / max(first_near - t, 1e-3) >= s.arrive_min_ms:
                return True
        return False

    def was_still(self) -> bool:
        """The ball vanished where something rested lately (a resting ball or a static
        white spot that keeps flickering in and out) and did not just arrive there."""
        pos = self.last_pos
        near_spot = any(self.last_seen - st <= self.s.still_memory_s and self._near(p, pos) for st, p in self.still_spots)
        return near_spot and not self.arrived_fast()

    def _judge_loss(self) -> dict:
        """Decide once, at the last sighting, which goal (if any) a disappearance could be."""
        s = self.s
        pos = self.last_pos
        still = self.was_still()
        mouth = None if still else (self.in_goal_mouth(pos) or self.coasted_mouth(pos, self.velocity()))
        far_end = None
        if pos[1] <= s.reserve_zone:
            far_end = "top"
        elif pos[1] >= 1 - s.reserve_zone:
            far_end = "bottom"
        return {"mouth": mouth, "reserve": far_end if far_end == s.hidden_end and not still else None}

    def _score(self, t: float, mouth: str, how: str) -> None:
        window = [v for (st, v) in self.speeds if self.last_seen - st <= 1.0]
        shot = max(window) if window else 0.0
        scorer = other(self.defender_of(mouth == "top"))
        self.goal_armed = False
        # A re-served goal is confirmed only when the ball is back, so its cooldown runs
        # from when it vanished, else a quick next goal would fall inside it.
        self.last_goal_t = self.last_seen if how == "reserve" else t
        self.prev_sample = None
        if self.on_goal:
            self.on_goal(scorer, {"goal": mouth, "speed_ms": round(shot, 2), "ball_lost_at": self.last_seen, "rule": how})

    def update(self, t: float, pos: tuple[float, float] | None, game: Game | None) -> None:
        s = self.s
        if self.last_t is not None and t - self.last_t > s.blind_s:
            self.forget_ball()
        self.ball = pos
        dt = 0.0 if self.last_t is None else min(max(t - self.last_t, 0.0), 0.2)
        self.last_t = t
        if pos is not None:
            # Re-serve: the hidden goal is confirmed when the ball comes back mid-field.
            if self.goal_armed and self.loss and self.loss["reserve"] and self.last_seen is not None:
                gone = t - self.last_seen
                if s.reserve_min_s <= gone <= s.reserve_max_s and abs(pos[1] - 0.5) <= s.reserve_band:
                    self._score(t, self.loss["reserve"], "reserve")
            self.loss = None
            if self.prev_sample is not None:
                pt, px, py = self.prev_sample
                gap = t - pt  # not dt: half_time keeps the 0.2 s cap after a dropout
                if 0 < gap <= 0.2:
                    d = math.hypot((pos[0] - px) * s.field_w_m, (pos[1] - py) * s.field_l_m)
                    v = d / gap
                    if v <= s.max_speed_ms:
                        self.speeds.append((t, v))
                        self.speed_now = v
            if self.last_seen is None or t - self.last_seen > 0.2:
                self.recent.clear()
            self.recent.append((t, pos[0], pos[1]))
            while t - self.recent[0][0] > 0.2:
                self.recent.popleft()
            self.history.append((t, pos[0], pos[1]))
            while t - self.history[0][0] > s.still_s:
                self.history.popleft()
            if self._still_now(t, pos):
                self.still_spots = [(st, p) for st, p in self.still_spots if not self._near(p, pos) and t - st <= s.still_memory_s]
                self.still_spots.append((t, pos))
            self.prev_sample = (t, pos[0], pos[1])
            self.last_pos = pos
            self.last_seen = t
            if self.in_goal_mouth(pos) is None and t - self.last_goal_t > s.goal_cooldown_s:
                self.goal_armed = True
            if game is not None and game.ended_at is None:
                self._stats(pos, game, dt)
        while self.speeds and t - self.speeds[0][0] > 3.0:
            self.speeds.popleft()

        if pos is None and self.last_seen is not None and self.last_pos is not None:
            if self.loss is None:
                self.loss = self._judge_loss()
            # Candidate, grace period, any sighting cancels it: the goal counts only after
            # the ball stayed gone goal_missing_s.
            if self.goal_armed and self.loss["mouth"] and t - self.last_seen >= s.goal_missing_s:
                self._score(t, self.loss["mouth"], "mouth")

    def _stats(self, pos: tuple[float, float], game: Game, dt: float) -> None:
        s = self.s
        top_half = pos[1] < 0.5
        # time the ball spends in a team's own half
        team = self.defender_of(top_half)
        game.half_time[team] += dt  # real frame interval, capped at 0.2 s
        if not game.heat:
            game.heat = [0] * (s.heat_cols * s.heat_rows)
        c = min(s.heat_cols - 1, int(pos[0] * s.heat_cols))
        r = min(s.heat_rows - 1, int(pos[1] * s.heat_rows))
        game.heat[r * s.heat_cols + c] += 1
        if self.speed_now > game.max_speed_ms:
            game.max_speed_ms = self.speed_now


class Match:
    """The current game plus the store; thread-safe for the web server."""

    def __init__(self, store, settings: Settings, clipper=None, clock=time.time, on_goal=None):
        self.store = store
        self.s = settings
        self.clipper = clipper
        self.on_goal = on_goal  # callable(team) for every detected goal, local game or not
        self.clock = clock
        self.lock = threading.RLock()
        self.game: Game | None = None
        self.tracker = Tracker(settings, on_goal=self._auto_goal)
        self.fps = 0.0
        self.status = "starting"
        self.last_frame_at = 0.0

    # --- game lifecycle -------------------------------------------------
    def start(self, red: list[str], black: list[str], target: int = 10) -> Game:
        with self.lock:
            if self.game and self.game.ended_at is None:
                self.end()
            now = self.clock()
            gid = self.store.create_game(red, black, target, now)
            for name in red + black:
                self.store.add_player(name)
            self.game = Game(id=gid, red=red, black=black, target=target, started_at=now)
            self.tracker.new_game()
            self.store.add_event(gid, now, "start", None, None, None)
            return self.game

    def end(self) -> None:
        with self.lock:
            g = self.game
            if not g or g.ended_at is not None:
                return
            g.ended_at = self.clock()
            if g.score["red"] != g.score["black"]:
                g.winner = "red" if g.score["red"] > g.score["black"] else "black"
            self.store.finish_game(g)
            self.store.add_event(g.id, g.ended_at, "end", g.winner, None, None)

    def adjust(self, team: str, delta: int) -> None:
        if team not in TEAMS or delta not in (1, -1):
            raise ValueError("bad team or delta")
        with self.lock:
            g = self.game
            if not g or g.ended_at is not None:
                raise ValueError("no running game")
            if delta == 1:
                self._goal(team, {"auto": False})
            else:
                if g.score[team] == 0:
                    return
                g.score[team] -= 1
                # drop that team's latest goal from the list
                for i in range(len(g.goals) - 1, -1, -1):
                    if g.goals[i]["team"] == team:
                        g.goals.pop(i)
                        break
                self.store.add_event(g.id, self.clock(), "correction", team, None, None)
                self.store.save_score(g)

    def swap_sides(self) -> None:
        with self.lock:
            self.s.top_goal_team = other(self.s.top_goal_team)

    # --- frames ---------------------------------------------------------
    def frame(self, t: float, pos: tuple[float, float] | None) -> None:
        with self.lock:
            g = self.game if self.game and self.game.ended_at is None else None
            self.tracker.update(t, pos, g)

    def picture_lost(self) -> None:
        """The analysis starts anew and first learns the table, which looks like a missing ball."""
        with self.lock:
            self.tracker.forget_ball()

    def _auto_goal(self, team: str, info: dict) -> None:
        if self.on_goal:
            self.on_goal(team)
        if self.game and self.game.ended_at is None:
            self._goal(team, dict(info, auto=True))

    def _goal(self, team: str, info: dict) -> None:
        g = self.game
        now = self.clock()
        g.score[team] += 1
        speed = info.get("speed_ms")
        eid = self.store.add_event(g.id, now, "goal", team, speed, None)
        goal = {
            "id": eid,
            "t": now,
            "team": team,
            "speed_ms": speed,
            "auto": info.get("auto", False),
            "rule": info.get("rule"),  # which auto rule fired: "mouth" or "reserve"
            "clip": None,
            "score": dict(g.score),
        }
        g.goals.append(goal)
        self.store.save_score(g)
        if self.clipper:
            self.clipper.request(eid, info.get("ball_lost_at", now), goal)
        # Won by 2 clear goals, as in the match app: 10:9 plays on to 11:9 or 12:10.
        if g.score[team] >= g.target and g.score[team] - g.score[other(team)] >= WIN_BY:
            self.end()

    # --- view -----------------------------------------------------------
    def current_status(self, stall_s: float = 5.0) -> str:
        """"live" only while frames keep arriving; a hung ffmpeg reads as "stalled",
        a camera that is off as "idle"."""
        if self.status == "live" and time.time() - self.last_frame_at > stall_s:
            return "stalled"
        return self.status

    def state(self) -> dict:
        with self.lock:
            g = self.game
            tr = self.tracker
            out = {
                "status": self.current_status(),
                "fps": round(self.fps, 1),
                "ball": tr.ball,
                "speed_ms": round(tr.speed_now, 2),
                "top_goal_team": self.s.top_goal_team,
                "goal_half_width": self.s.goal_half_width,
                "goal_zone": self.s.goal_zone,
                "heat_cols": self.s.heat_cols,
                "heat_rows": self.s.heat_rows,
                "game": None,
            }
            if g:
                total = sum(g.half_time.values()) or 1
                end = g.ended_at or self.clock()
                out["game"] = {
                    "id": g.id,
                    "red": g.red,
                    "black": g.black,
                    "target": g.target,
                    "score": g.score,
                    "running": g.ended_at is None,
                    "winner": g.winner,
                    "elapsed_s": round(end - g.started_at, 1),
                    "max_speed_ms": round(g.max_speed_ms, 2),
                    "half_share": {k: round(v / total, 3) for k, v in g.half_time.items()},
                    "heat": g.heat,
                    "goals": g.goals[-10:][::-1],
                }
            return out
