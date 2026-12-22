import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from types import SimpleNamespace
from unittest import mock

from foosball.__main__ import App, hidden_end
from foosball.game import Match, Settings
from foosball.store import Store
from foosball.web import make_handler


class HealthTest(unittest.TestCase):
    def setUp(self):
        self.stopped = []
        match = Match(Store(":memory:"), Settings())
        match.status = "idle"
        app = SimpleNamespace(match=match, stopped=lambda: self.stopped)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(app))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)

    def get(self, path, data=None, headers={}):
        request = urllib.request.Request(f"http://127.0.0.1:{self.httpd.server_port}{path}", data, headers)
        try:
            with urllib.request.urlopen(request, timeout=5) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.load(e)

    def test_camera_off_is_healthy(self):
        for path in ("/healthz", "/readyz"):
            code, body = self.get(path)
            self.assertEqual((code, body["ok"], body["status"]), (200, True, "idle"))

    def test_stopped_thread_is_not_healthy(self):
        self.stopped = ["analyzer"]
        code, body = self.get("/healthz")
        self.assertEqual((code, body["ok"], body["stopped"]), (200, False, ["analyzer"]))
        self.assertEqual(self.get("/readyz")[0], 503)

    def test_post_needs_json_so_another_site_cannot_send_it(self):
        self.assertEqual(self.get("/api/games", b"{}")[0], 415)
        self.assertEqual(self.get("/api/games", b"{}", {"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.get("/api/games", b"{}", {"Content-Type": "application/json"})[0], 200)


class StoppedTest(unittest.TestCase):
    def test_threads_that_never_started_count_as_stopped(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.dict("os.environ", DATA_DIR=d):
            app = App()
            self.assertEqual(app.stopped(), ["analyzer", "analyzer-watchdog", "clip-rec", "clip-cut"])
            for t in (app.analyzer, app.analyzer.watchdog, *app.clipper.threads):
                t.is_alive = lambda: True
            self.assertEqual(app.stopped(), [])

    def test_hidden_end_is_checked(self):
        self.assertEqual(hidden_end("top"), "top")
        with self.assertRaises(ValueError):
            hidden_end("left")
