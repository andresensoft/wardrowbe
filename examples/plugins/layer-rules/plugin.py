"""Example Wardrowbe plugin: two outfit rules in one file, using only the standard library.

- In the cold, shorts, tank tops and sandals are left out and the AI is asked for long sleeves.
- A sweater is only worn over a plain top.

Change the constants and rules below to your own, then restart this container.
"""

import base64
import hashlib
import hmac
import json
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

COLD_BELOW_CELSIUS = 12
NOT_IN_THE_COLD = {"shorts", "tank-top", "sandals"}
NEEDS_A_TOP_UNDERNEATH = {"sweater"}
GOES_UNDERNEATH = ("t-shirt", "top", "shirt", "blouse", "tank-top")

MAX_BODY_BYTES = 5 * 1024 * 1024
MAX_AGE_SECONDS = 300


def prepare(data: dict) -> dict:
    if data["weather"]["feels_like"] >= COLD_BELOW_CELSIUS:
        return {}
    return {
        "exclude_item_ids": [i["id"] for i in data["items"] if i["type"] in NOT_IN_THE_COLD],
        "note": "It is cold: choose long sleeves.",
    }


def check(data: dict) -> dict:
    items = {item["id"]: item for item in data["items"]}
    base_layers = sorted(
        (i for i in data["items"] if i["type"] in GOES_UNDERNEATH),
        key=lambda i: GOES_UNDERNEATH.index(i["type"]),
    )
    verdicts = []
    for outfit in data["outfits"]:
        types = {items[iid]["type"] for iid in outfit["item_ids"]}
        if not types & NEEDS_A_TOP_UNDERNEATH or types & set(GOES_UNDERNEATH):
            continue
        if base_layers:
            verdicts.append({"index": outfit["index"], "add_item_ids": [base_layers[0]["id"]]})
        else:
            verdicts.append({"index": outfit["index"], "reject": True})
    return {"outfits": verdicts}


def handle_event(event: str, data: dict) -> dict:
    print(event, data, flush=True)
    return {}


def is_signed(secret: str, headers, body: bytes) -> bool:
    """Whether Wardrowbe sent this request, recently (see standardwebhooks.com)."""
    message_id = headers.get("webhook-id", "")
    timestamp = headers.get("webhook-timestamp", "")
    if not timestamp.isdecimal() or abs(time.time() - int(timestamp)) > MAX_AGE_SECONDS:
        return False
    key = base64.b64decode(secret.removeprefix("whsec_"))
    signed = f"{message_id}.{timestamp}.".encode() + body
    expected = "v1," + base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode()
    return any(
        hmac.compare_digest(expected.encode(), candidate.encode())
        for candidate in headers.get("webhook-signature", "").split()
    )


class Handler(BaseHTTPRequestHandler):
    secret = ""

    def do_POST(self) -> None:
        length = int(self.headers.get("content-length", 0))
        if length > MAX_BODY_BYTES:
            return self._answer(413, {"error": "too large"})
        body = self.rfile.read(length)
        if not is_signed(self.secret, self.headers, body):
            return self._answer(401, {"error": "bad signature"})

        message = json.loads(body)
        kind, data = message["type"], message["data"]
        if kind == "outfit.prepare":
            return self._answer(200, prepare(data))
        if kind == "outfit.check":
            return self._answer(200, check(data))
        if kind == "ping":  # the settings page asking whether this plugin is up
            return self._answer(200, {})
        return self._answer(200, handle_event(kind, data))

    def _answer(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    Handler.secret = os.environ["PLUGIN_SECRET"]
    ThreadingHTTPServer(("", 8080), Handler).serve_forever()
