"""Entry point: python3 -m foosball"""

from __future__ import annotations

import logging
import os

from .capture import Analyzer, Clipper
from .forward import Forwarder
from .game import Match, Settings
from .store import Store
from .web import serve


def hidden_end(value: str) -> str:
    if value not in ("", "top", "bottom"):
        raise ValueError("HIDDEN_END must be top, bottom or empty")
    return value


class App:
    def __init__(self):
        self.data_dir = os.environ.get("DATA_DIR", "/data")
        os.makedirs(self.data_dir, exist_ok=True)
        self.calib_path = os.path.join(self.data_dir, "calibration.json")
        url = os.environ.get("SOURCE_URL", "rtsp://go2rtc:8554/foos")
        self.store = Store(os.path.join(self.data_dir, "foosball.db"))
        self.clipper = Clipper(url, self.data_dir, self.store)
        self.forwarder = Forwarder.from_env(os.environ)
        self.match = Match(self.store, Settings(
            field_w_m=float(os.environ.get("FIELD_W_M", "0.64")),
            field_l_m=float(os.environ.get("FIELD_L_M", "1.17")),
            hidden_end=hidden_end(os.environ.get("HIDDEN_END", "")),
        ), clipper=self.clipper, on_goal=self.forwarder and self.forwarder.goal)
        self.analyzer = Analyzer(
            url,
            self.match,
            self.calib_path,
            width=int(os.environ.get("WARP_W", "120")),
            height=int(os.environ.get("WARP_H", "200")),
            fps=int(os.environ.get("FPS", "25")),
            white_level=int(os.environ.get("WHITE_LEVEL", "225")),
        )

    def stopped(self) -> list[str]:
        """Names of the worker threads that no longer run; empty while the app is well."""
        threads = [self.analyzer, self.analyzer.watchdog, *self.clipper.threads]
        if self.forwarder:
            threads.append(self.forwarder.thread)
        return [t.name for t in threads if not t.is_alive()]


def main() -> None:
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(name)s %(levelname)s %(message)s")
    app = App()
    if app.forwarder:
        app.forwarder.thread.start()
    app.clipper.start()
    app.analyzer.start()
    serve(app, os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", "8080")))


if __name__ == "__main__":
    main()
