import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

from foosball.forward import STALE_S, Forwarder
from foosball.game import Match, Settings
from foosball.store import Store

ENV = {"FOTBALEK_URL": "https://score.example", "TABLE_TOKEN": "made-up", "FOTBALEK_RED_SIDE": "orange"}


class FakeApp(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.seen.append((self.path, self.headers["Authorization"], body))
        self.send_response(self.server.code)
        self.send_header("Location", "/elsewhere")
        self.send_header("Content-Length", "0")
        self.end_headers()

    do_GET = do_POST

    def log_message(self, *args):
        pass


class SendTest(unittest.TestCase):
    def setUp(self):
        self.app = HTTPServer(("127.0.0.1", 0), FakeApp)
        self.app.seen, self.app.code = [], 200
        threading.Thread(target=self.app.serve_forever, daemon=True).start()
        self.addCleanup(self.app.server_close)
        self.addCleanup(self.app.shutdown)
        self.forwarder = Forwarder(f"http://127.0.0.1:{self.app.server_port}/", "made-up", "orange")

    def send(self, code):
        self.app.code = code
        with self.assertLogs("foosball.forward", "INFO") as logs:
            self.forwarder.send("blue")
        self.assertEqual(self.app.seen, [("/api/table/goal", "Bearer made-up", {"side": "blue"})])
        self.assertNotIn("made-up", "".join(logs.output))
        return logs.records[0].levelname

    def test_goal_is_posted_with_the_token(self):
        self.assertEqual(self.send(200), "INFO")

    def test_no_running_match_is_not_a_fault(self):
        self.assertEqual(self.send(409), "INFO")

    def test_refusal_is_reported_and_not_repeated(self):
        self.assertEqual(self.send(401), "WARNING")

    def test_redirect_is_not_followed(self):
        self.assertEqual(self.send(302), "WARNING")

    def test_unreachable_app_does_not_raise(self):
        f = Forwarder("http://127.0.0.1:1", "made-up", "orange")
        with self.assertLogs("foosball.forward", "WARNING"):
            f.send("blue")


class ForwarderTest(unittest.TestCase):
    def test_off_without_configuration(self):
        self.assertIsNone(Forwarder.from_env({}))
        self.assertIsNone(Forwarder.from_env(dict.fromkeys(ENV, "")))

    def test_half_filled_or_wrong_configuration_is_an_error(self):
        for change in ({"TABLE_TOKEN": ""}, {"FOTBALEK_RED_SIDE": "red"}, {"FOTBALEK_URL": "http://score.example"}):
            with self.assertRaises(ValueError):
                Forwarder.from_env(ENV | change)

    def test_token_unfit_for_a_header_is_refused_without_showing_it(self):
        for token in ("made-up\n", "made up", "made-up-ž"):
            with self.assertRaises(ValueError) as e:
                Forwarder.from_env(ENV | {"TABLE_TOKEN": token})
            self.assertNotIn("made", str(e.exception))

    def test_detected_goal_is_reported_without_a_local_game(self):
        f = Forwarder.from_env(ENV)
        match = Match(Store(":memory:"), Settings(), on_goal=f.goal)
        match.tracker.on_goal("red", {})
        match.tracker.on_goal("black", {})
        self.assertEqual([f.q.get_nowait()[1] for _ in range(2)], ["orange", "blue"])
        self.assertIsNone(match.game)

    def test_stale_goal_is_dropped(self):
        now = [0.0]
        f = Forwarder(*ENV.values(), clock=lambda: now[0])
        sent, done = [], threading.Event()
        f.send = lambda side: (sent.append(side), done.set())
        f.goal("red")
        now[0] = STALE_S + 1
        f.goal("black")
        with self.assertLogs("foosball.forward", "WARNING"):
            f.thread.start()
            self.assertTrue(done.wait(5))
        self.assertEqual(sent, ["blue"])


if __name__ == "__main__":
    unittest.main()
