"""Reports detected goals to the match app (POST /api/table/goal).

A goal is sent once and never repeated: after a timeout nobody knows whether it was
counted, and a missing goal is easier to add by hand than a double one to notice.
"""

from __future__ import annotations

import http.client
import json
import logging
import queue
import re
import threading
import time
import urllib.error
import urllib.request

log = logging.getLogger("foosball.forward")
SIDES = ("blue", "orange")
STALE_S = 10.0  # an older goal could land in the next match
TIMEOUT_S = 5.0


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect would carry the token to another address."""

    def redirect_request(self, *args):
        return None


class Forwarder:
    def __init__(self, url: str, token: str, red_side: str, clock=time.time):
        if not url.startswith(("https://", "http://localhost:", "http://127.0.0.1:")):
            raise ValueError("FOTBALEK_URL must start with https://")
        if red_side not in SIDES:
            raise ValueError("FOTBALEK_RED_SIDE must be blue or orange")
        # http.client would quote a header it cannot send, token included, in its error.
        if not re.fullmatch(r"[!-~]+", token):
            raise ValueError("TABLE_TOKEN must be printable ASCII without spaces")
        self.url = url.rstrip("/") + "/api/table/goal"
        self.token = token
        self.sides = {"red": red_side, "black": SIDES[1 - SIDES.index(red_side)]}
        self.clock = clock
        self.opener = urllib.request.build_opener(NoRedirect)
        self.q: queue.Queue = queue.Queue()
        self.thread = threading.Thread(target=self._run, daemon=True, name="forwarder")

    @classmethod
    def from_env(cls, env) -> Forwarder | None:
        """None when nothing is set; a half-filled configuration is an error."""
        values = [env.get(k, "") for k in ("FOTBALEK_URL", "TABLE_TOKEN", "FOTBALEK_RED_SIDE")]
        if not any(values):
            return None
        if not all(values):
            raise ValueError("set FOTBALEK_URL, TABLE_TOKEN and FOTBALEK_RED_SIDE together")
        return cls(*values)

    def goal(self, team: str) -> None:
        """Called by the tracker for every detected goal; never blocks it."""
        self.q.put((self.clock(), self.sides[team]))

    def _run(self) -> None:
        while True:
            at, side = self.q.get()
            if self.clock() - at > STALE_S:
                log.warning("goal for %s not sent: it waited too long", side)
            else:
                self.send(side)

    def send(self, side: str) -> None:
        request = urllib.request.Request(
            self.url,
            data=json.dumps({"side": side}).encode(),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "User-Agent": "fotbalek-camera",
            },
        )
        try:
            with self.opener.open(request, timeout=TIMEOUT_S):
                log.info("goal for %s sent", side)
        except urllib.error.HTTPError as e:
            e.close()
            if e.code == 409:
                log.info("goal for %s not counted: no match is running", side)
            else:
                log.warning("goal for %s refused: HTTP %d", side, e.code)
        except (OSError, http.client.HTTPException) as e:
            log.warning("goal for %s may be lost: %s", side, type(e).__name__)
