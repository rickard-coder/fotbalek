"""SQLite store for players, games and events."""

from __future__ import annotations

import json
import sqlite3
import threading

SCHEMA = """
CREATE TABLE IF NOT EXISTS players (
  name TEXT PRIMARY KEY,
  created_at REAL NOT NULL DEFAULT (strftime('%s','now'))
);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at REAL NOT NULL,
  ended_at REAL,
  red TEXT NOT NULL,
  black TEXT NOT NULL,
  target INTEGER NOT NULL,
  red_score INTEGER NOT NULL DEFAULT 0,
  black_score INTEGER NOT NULL DEFAULT 0,
  winner TEXT,
  max_speed_ms REAL,
  stats TEXT
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id),
  t REAL NOT NULL,
  type TEXT NOT NULL,
  team TEXT,
  speed_ms REAL,
  clip TEXT
);
CREATE INDEX IF NOT EXISTS events_game ON events(game_id);
"""


class Store:
    def __init__(self, path: str):
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.executescript(SCHEMA)
        self.lock = threading.Lock()

    def _x(self, sql: str, args=()):
        with self.lock:
            return self.db.execute(sql, args)

    def add_player(self, name: str) -> None:
        name = name.strip()
        if name:
            self._x("INSERT OR IGNORE INTO players(name) VALUES (?)", (name,))

    def players(self) -> list[str]:
        return [r[0] for r in self._x("SELECT name FROM players ORDER BY name COLLATE NOCASE")]

    def create_game(self, red: list[str], black: list[str], target: int, t: float) -> int:
        cur = self._x(
            "INSERT INTO games(started_at, red, black, target) VALUES (?,?,?,?)",
            (t, json.dumps(red), json.dumps(black), target),
        )
        return cur.lastrowid

    def save_score(self, g) -> None:
        self._x(
            "UPDATE games SET red_score=?, black_score=?, max_speed_ms=? WHERE id=?",
            (g.score["red"], g.score["black"], g.max_speed_ms, g.id),
        )

    def finish_game(self, g) -> None:
        stats = {"half_time": g.half_time, "heat": g.heat}
        self._x(
            "UPDATE games SET ended_at=?, red_score=?, black_score=?, winner=?, max_speed_ms=?, stats=? WHERE id=?",
            (g.ended_at, g.score["red"], g.score["black"], g.winner, g.max_speed_ms, json.dumps(stats), g.id),
        )

    def add_event(self, game_id, t, type_, team, speed, clip) -> int:
        cur = self._x(
            "INSERT INTO events(game_id, t, type, team, speed_ms, clip) VALUES (?,?,?,?,?,?)",
            (game_id, t, type_, team, speed, clip),
        )
        return cur.lastrowid

    def set_clip(self, event_id: int, clip: str) -> None:
        self._x("UPDATE events SET clip=? WHERE id=?", (clip, event_id))

    def games(self, limit: int = 50) -> list[dict]:
        rows = self._x(
            "SELECT id, started_at, ended_at, red, black, target, red_score, black_score, winner, max_speed_ms"
            " FROM games ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        keys = ["id", "started_at", "ended_at", "red", "black", "target", "red_score", "black_score", "winner", "max_speed_ms"]
        out = []
        for r in rows:
            d = dict(zip(keys, r))
            d["red"] = json.loads(d["red"])
            d["black"] = json.loads(d["black"])
            out.append(d)
        return out
