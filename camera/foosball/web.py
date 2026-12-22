"""HTTP: the live page, calibration page, JSON API and goal clips."""

from __future__ import annotations

import json
import logging
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .capture import load_calibration, save_calibration
from .game import TEAMS

log = logging.getLogger("foosball.web")
STATIC = os.path.join(os.path.dirname(__file__), "static")
CLIP_RE = re.compile(r"^/clips/(goal-\d+\.mp4)$")
MAX_BODY = 16 * 1024


def clean_names(v) -> list[str]:
    if not isinstance(v, list):
        raise ValueError("players must be a list")
    out = []
    for n in v[:2]:
        if not isinstance(n, str):
            raise ValueError("player name must be text")
        n = n.strip()[:40]
        if n:
            out.append(n)
    return out


def make_handler(app):
    class Handler(BaseHTTPRequestHandler):
        server_version = "foosball-live"

        def log_message(self, fmt, *args):  # quiet access log
            log.debug(fmt, *args)

        def _send(self, code, body: bytes, ctype="application/json", extra=None):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _json(self, obj, code=200):
            self._send(code, json.dumps(obj).encode())

        def _body(self) -> dict:
            n = int(self.headers.get("Content-Length") or 0)
            if n < 0:
                raise ValueError("bad Content-Length")
            if n > MAX_BODY:
                raise ValueError("body too large")
            raw = self.rfile.read(n) if n else b"{}"
            data = json.loads(raw or b"{}")
            if not isinstance(data, dict):
                raise ValueError("body must be an object")
            return data

        def _static(self, name, ctype):
            with open(os.path.join(STATIC, name), "rb") as f:
                self._send(200, f.read(), ctype)

        def do_HEAD(self):
            self.do_GET()

        def do_GET(self):
            path = self.path.split("?", 1)[0]
            if path in ("/", "/index.html"):
                return self._static("index.html", "text/html; charset=utf-8")
            if path == "/calibrate":
                return self._static("calibrate.html", "text/html; charset=utf-8")
            if path in ("/healthz", "/readyz"):
                # A camera that is off is normal ("idle"), so ok only says that the app's
                # own threads run. /healthz always answers 200, /readyz 503 when not ok.
                stopped = app.stopped()
                code = 503 if stopped and path == "/readyz" else 200
                return self._json({"ok": not stopped, "status": app.match.current_status(),
                                   "fps": round(app.match.fps, 1), "stopped": stopped}, code)
            if path == "/api/state":
                return self._json(app.match.state())
            if path == "/api/players":
                return self._json(app.store.players())
            if path == "/api/games":
                return self._json(app.store.games())
            if path == "/api/calibration":
                return self._json(load_calibration(app.calib_path))
            m = CLIP_RE.match(path)
            if m:
                p = os.path.join(app.data_dir, "clips", m.group(1))
                if os.path.isfile(p):
                    with open(p, "rb") as f:
                        return self._send(200, f.read(), "video/mp4")
            return self._json({"error": "not found"}, 404)

        def do_POST(self):
            path = self.path.split("?", 1)[0]
            # Another site's page cannot send JSON here without asking first (CORS).
            if self.headers.get_content_type() != "application/json":
                return self._json({"error": "Content-Type must be application/json"}, 415)
            try:
                data = self._body()
                if path == "/api/games":
                    red, black = clean_names(data.get("red", [])), clean_names(data.get("black", []))
                    target = int(data.get("target", 10))
                    if not 1 <= target <= 99:
                        raise ValueError("target 1-99")
                    app.match.start(red, black, target)
                elif path == "/api/games/current/goal":
                    team = data.get("team")
                    if team not in TEAMS:
                        raise ValueError("team must be red or black")
                    app.match.adjust(team, int(data.get("delta", 1)))
                elif path == "/api/games/current/end":
                    app.match.end()
                elif path == "/api/swap":
                    app.match.swap_sides()
                    cal = load_calibration(app.calib_path)
                    cal["top_goal_team"] = app.match.s.top_goal_team
                    save_calibration(app.calib_path, cal)
                elif path == "/api/calibration":
                    cal = load_calibration(app.calib_path)
                    cal["corners"] = data.get("corners")
                    if "white_level" in data:
                        level = int(data["white_level"])
                        if not 1 <= level <= 255:
                            raise ValueError("white_level must be 1..255")
                        cal["white_level"] = level
                    save_calibration(app.calib_path, cal)
                    app.analyzer.restart()
                else:
                    return self._json({"error": "not found"}, 404)
            except (ValueError, TypeError, json.JSONDecodeError) as e:
                return self._json({"error": str(e)}, 400)
            return self._json(app.match.state())

    return Handler


def serve(app, host: str, port: int) -> None:
    httpd = ThreadingHTTPServer((host, port), make_handler(app))
    httpd.daemon_threads = True
    log.info("listening on %s:%d", host, port)
    httpd.serve_forever()
