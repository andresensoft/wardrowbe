import asyncio
import base64
import hashlib
import hmac
import json
import time
from typing import Any
from uuid import uuid4

import httpx

from app.plugins.config import PluginConfig, signing_key
from app.plugins.health import PluginStatus, record_call

API_VERSION = 1
TIMEOUT_SECONDS = 3.0
MAX_RESPONSE_BYTES = 256 * 1024


class PluginError(Exception):
    pass


# The Standard Webhooks scheme (standardwebhooks.com), so that a plugin author can verify a
# request with an existing library.
def signature_headers(plugin: PluginConfig, message_id: str, body: bytes) -> dict[str, str]:
    assert plugin.secret is not None
    timestamp = str(int(time.time()))
    key = signing_key(plugin.secret.get_secret_value())
    signed = f"{message_id}.{timestamp}.".encode() + body
    signature = base64.b64encode(hmac.new(key, signed, hashlib.sha256).digest()).decode()
    return {
        "webhook-id": message_id,
        "webhook-timestamp": timestamp,
        "webhook-signature": f"v1,{signature}",
    }


async def _post(
    plugin: PluginConfig, headers: dict[str, str], body: bytes, timeout: float
) -> bytes:
    assert plugin.url is not None
    # No redirects and no proxy from the environment: the wardrobe data goes to the address the
    # operator wrote down and nowhere else.
    async with (
        httpx.AsyncClient(timeout=timeout, follow_redirects=False, trust_env=False) as client,
        client.stream("POST", plugin.url, content=body, headers=headers) as response,
    ):
        if not response.is_success:
            raise PluginError(f"HTTP {response.status_code}")
        received = bytearray()
        async for chunk in response.aiter_bytes():
            received += chunk
            if len(received) > MAX_RESPONSE_BYTES:
                raise PluginError("response too large")
        return bytes(received)


async def call_plugin(
    plugin: PluginConfig,
    message_type: str,
    data: dict[str, Any],
    message_id: str | None = None,
    timeout: float | None = None,
) -> bytes:
    if not plugin.has_service:
        raise PluginError("the plugin has no service")
    timeout = timeout or TIMEOUT_SECONDS
    message_id = message_id or str(uuid4())
    body = json.dumps({"version": API_VERSION, "type": message_type, "data": data}).encode()
    headers = {
        "content-type": "application/json",
        **signature_headers(plugin, message_id, body),
    }
    status: PluginStatus
    try:
        # httpx limits each read, not the whole call, so a plugin that trickles its answer
        # would otherwise hold the request open.
        answer = await asyncio.wait_for(_post(plugin, headers, body, timeout), timeout)
    except TimeoutError:
        status, error = "unreachable", PluginError(f"no answer within {timeout:g} seconds")
    except (httpx.HTTPError, httpx.InvalidURL) as e:
        status, error = "unreachable", PluginError(type(e).__name__)
    except PluginError as e:
        status, error = "error", e
    else:
        status, error = "ok", None
    await record_call(plugin.name, status, data.get("user_id"))
    if error is not None:
        raise error
    return answer
