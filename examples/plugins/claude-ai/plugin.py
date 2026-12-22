"""Wardrowbe plugin that answers the app's AI requests with Claude.

Needs an API key from https://platform.claude.com in ANTHROPIC_API_KEY. Which model answers which
task is chosen per account under Settings > Plugins; plugins.example.json lists the choices.
When Claude cannot answer, this service says so with an error status and Wardrowbe goes on to the
AI endpoint from its own configuration.
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import anthropic

# Used when an account has no setting for a task.
DEFAULT_MODELS = {
    "photo": "claude-haiku-5-5",
    "outfits": "claude-sonnet-5-6",
    "assistant": "claude-haiku-5-5",
}
# How long Claude thinks before it answers. More costs more and takes longer.
EFFORT = {"photo": "low", "outfits": "medium", "assistant": "low"}

# Claude's thinking counts towards max_tokens, so a small limit would leave no room for the answer.
MIN_TOKENS = 4096
MAX_TOKENS = 16000

# Below the time Wardrowbe waits (AI_TIMEOUT, 120 seconds by default), both tries together.
CLAUDE_TIMEOUT_SECONDS = 50
CLAUDE_RETRIES = 1
# Below the 3 seconds Wardrowbe waits for a ping.
PING_TIMEOUT_SECONDS = 2
# How long a failed request keeps showing in the overview unless a later one succeeds.
PROBLEM_SECONDS = 900

MAX_BODY_BYTES = 50 * 1024 * 1024
MAX_AGE_SECONDS = 300

JSON_ONLY = "Answer with the JSON only, without any other text and without a code block."
DATA_URL = re.compile(r"data:(image/(?:jpeg|png|webp|gif));base64,(.+)", re.DOTALL)
CODE_BLOCK = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)

logger = logging.getLogger("claude-ai")


class ClaudeError(Exception):
    """Claude gave no usable answer; the message is safe to log and to send back."""


def to_claude(messages: list[dict]) -> tuple[str, list[dict]]:
    """An OpenAI-style conversation as Claude's system prompt and messages."""
    system, turns = [], []
    for message in messages:
        content = message["content"]
        parts = [{"type": "text", "text": content}] if isinstance(content, str) else content
        if message["role"] == "system":
            system += [part["text"] for part in parts]
        else:
            turns.append({"role": message["role"], "content": [_block(part) for part in parts]})
    return "\n\n".join(system), turns


def _block(part: dict) -> dict:
    if part["type"] == "text":
        return {"type": "text", "text": part["text"]}
    match = DATA_URL.fullmatch(part["image_url"]["url"])
    if match is None:
        raise ValueError("unsupported image")
    media_type, data = match.groups()
    return {
        "type": "image",
        "source": {"type": "base64", "media_type": media_type, "data": data},
    }


class Claude:
    def __init__(self, client: anthropic.Anthropic):
        self.client = client
        # When and why the last request failed. Listing models works without credit, so a ping
        # that did nothing else would not notice an empty account.
        self.problem: tuple[float, str] | None = None

    def complete(self, data: dict) -> dict:
        task = data["task"] if data["task"] in DEFAULT_MODELS else "assistant"
        model = data.get("settings", {}).get(f"{task}_model") or DEFAULT_MODELS[task]
        system, messages = to_claude(data["messages"])
        if data.get("json"):
            system = f"{system}\n\n{JSON_ONLY}".strip()

        started = time.monotonic()
        try:
            response = self.client.messages.create(
                model=model,
                max_tokens=min(max(data.get("max_tokens", 0), MIN_TOKENS), MAX_TOKENS),
                output_config={"effort": EFFORT[task]},
                system=system or anthropic.omit,
                messages=messages,
            )
        except anthropic.APIError as e:
            self.problem = (time.monotonic(), describe(e))
            raise ClaudeError(describe(e)) from e
        self.problem = None

        usage = response.usage
        logger.info(
            "%s: %s, %d tokens in, %d out, %.1f s",
            task,
            response.model,
            usage.input_tokens,
            usage.output_tokens,
            time.monotonic() - started,
        )
        if response.stop_reason != "end_turn":
            raise ClaudeError(f"stopped early: {response.stop_reason}")
        text = "".join(block.text for block in response.content if block.type == "text").strip()
        if data.get("json") and (block := CODE_BLOCK.fullmatch(text)):
            text = block.group(1)
        if not text:
            raise ClaudeError("empty answer")
        return {"content": text, "model": response.model}

    def ping(self) -> dict:
        if self.problem and time.monotonic() - self.problem[0] < PROBLEM_SECONDS:
            raise ClaudeError(self.problem[1])
        try:
            self.client.with_options(timeout=PING_TIMEOUT_SECONDS, max_retries=0).models.list(
                limit=1
            )
        except anthropic.APIError as e:
            raise ClaudeError(describe(e)) from e
        return {}


def describe(error: anthropic.APIError) -> str:
    match error:
        case anthropic.AuthenticationError():
            return "the API key was refused"
        case anthropic.PaymentRequiredError():
            return "there is a problem with the billing"
        case anthropic.PermissionDeniedError():
            return "the API key may not do this"
        case anthropic.NotFoundError():
            return "the model does not exist"
        case anthropic.RateLimitError():
            return "the usage limit is reached"
        case anthropic.APIStatusError():
            return f"HTTP {error.status_code}: {error.message}"
        case anthropic.APITimeoutError():
            return "no answer in time"
        case _:
            return "no connection"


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
    claude: Claude | None = None  # None without an API key

    def do_POST(self) -> None:
        length = int(self.headers.get("content-length", 0))
        if length > MAX_BODY_BYTES:
            return self._answer(413, {"error": "too large"})
        body = self.rfile.read(length)
        if not is_signed(self.secret, self.headers, body):
            return self._answer(401, {"error": "bad signature"})

        message = json.loads(body)
        if message["type"] not in ("ai.complete", "ping"):
            return self._answer(200, {})
        try:
            if self.claude is None:
                raise ClaudeError("ANTHROPIC_API_KEY is not set")
            if message["type"] == "ping":
                return self._answer(200, self.claude.ping())
            return self._answer(200, self.claude.complete(message["data"]))
        except ClaudeError as e:
            logger.warning("%s failed: %s", message["type"], e)
            return self._answer(502, {"error": str(e)})
        except (KeyError, TypeError, ValueError) as e:
            logger.warning("%s could not be read: %s", message["type"], type(e).__name__)
            return self._answer(400, {"error": "invalid request"})

    def _answer(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args) -> None:
        pass  # the lines above say more


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    Handler.secret = os.environ["PLUGIN_SECRET"]
    if os.environ.get("ANTHROPIC_API_KEY"):
        Handler.claude = Claude(
            anthropic.Anthropic(timeout=CLAUDE_TIMEOUT_SECONDS, max_retries=CLAUDE_RETRIES)
        )
    else:
        logger.warning("ANTHROPIC_API_KEY is not set, Wardrowbe uses its own AI endpoint")
    ThreadingHTTPServer(("", 8080), Handler).serve_forever()
