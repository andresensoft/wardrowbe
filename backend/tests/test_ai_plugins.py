import base64
import importlib.util
import json
from http.server import BaseHTTPRequestHandler
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import httpx
import pytest
from PIL import Image

from app.models.item import ClothingItem
from app.plugins.ai import AIPlugins
from app.plugins.config import PluginConfig
from app.services.ai_service import AIService
from app.workers.tagging import tag_item_image
from tests.test_plugins import EXAMPLES, SECRET, _option, _replying, _setting, serve  # noqa: F401

CHAT = "/api/v1/ai/chat/completions"
PIXEL = "data:image/png;base64," + base64.b64encode(b"not really a picture").decode()
TAGS = {"type": "sweater", "primary_color": "red", "material": "wool"}


def _plugin(url: str, **overrides) -> PluginConfig:
    return PluginConfig(
        **{
            "name": f"ai-{uuid4().hex[:8]}",
            "url": url,
            "secret": SECRET,
            "hooks": ["ai.complete"],
            "settings": [_setting(key="photo_model")],
            **overrides,
        }
    )


def _user(**fields):
    return SimpleNamespace(
        **{
            "id": uuid4(),
            "email": "someone@example.com",
            "disabled_plugins": [],
            "plugin_settings": {},
            **fields,
        }
    )


@pytest.fixture
def install():
    patches = []

    def _install(*plugins: PluginConfig) -> None:
        for module in ("plugins.ai", "api.plugins", "api.api_keys"):
            patcher = patch(f"app.{module}.get_plugins", return_value=plugins)
            patcher.start()
            patches.append(patcher)

    yield _install
    for patcher in reversed(patches):
        patcher.stop()


@pytest.fixture
def photo(tmp_path):
    path = tmp_path / "photo.jpg"
    Image.new("RGB", (60, 80), "red").save(path)
    return path


def _recording(seen: list, *answers: dict | int):
    """Answers in turn with a body or an error status, and keeps the last one."""
    left = list(answers)

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["content-length"])))
            seen.append(SimpleNamespace(path=self.path, headers=dict(self.headers), body=body))
            answer = left.pop(0) if len(left) > 1 else left[0]
            status, payload = (answer, {}) if isinstance(answer, int) else (200, answer)
            reply = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)

        def log_message(self, *args):
            pass

    return Handler


def _endpoint(content: str = "from the endpoint"):
    """The app's own AI endpoint; plugins are reached over real HTTP instead."""
    reply = httpx.Response(
        200,
        json={"model": "own", "choices": [{"message": {"content": content}}]},
        request=httpx.Request("POST", "http://own.test"),
    )
    return patch("httpx.AsyncClient.post", AsyncMock(return_value=reply))


class TestAIService:
    @pytest.mark.asyncio
    async def test_a_photo_is_read_by_the_plugin_alone(self, serve, install, photo):  # noqa: F811
        seen = []
        plugin = _plugin(
            serve(_recording(seen, {"content": json.dumps(TAGS)}, {"content": "A red sweater"}))
        )
        install(plugin)
        user = _user(plugin_settings={plugin.name: {"photo_model": "two"}})
        with _endpoint() as endpoint:
            tags = await AIService(plugins=AIPlugins.for_user(user)).analyze_image(
                photo, locale="en"
            )
        assert (tags.type, tags.material, tags.description) == ("sweater", "wool", "A red sweater")
        endpoint.assert_not_called()

        request = seen[0].body
        assert request["type"] == "ai.complete"
        assert request["data"]["task"] == "photo"
        assert request["data"]["settings"] == {"photo_model": "two"}
        assert request["data"]["messages"][1]["content"][0]["type"] == "image_url"
        # The key of the app's own AI endpoint is not the plugin's business.
        assert "authorization" not in {name.lower() for name in seen[0].headers}

    @pytest.mark.asyncio
    @pytest.mark.parametrize("answer", [502, {"content": " "}, {"text": "wrong field"}])
    async def test_the_endpoint_steps_in_when_the_plugin_has_no_answer(
        self,
        serve,  # noqa: F811
        install,
        answer,
    ):
        install(_plugin(serve(_recording([], answer))))
        service = AIService(plugins=AIPlugins.for_user(_user()))
        with _endpoint():
            result = await service.generate_text("suggest an outfit", return_metadata=True)
        assert (result.content, result.endpoint) == ("from the endpoint", "default")

    @pytest.mark.asyncio
    async def test_an_outfit_names_the_plugin_and_model_that_made_it(
        self,
        serve,  # noqa: F811
        install,
    ):
        seen = []
        plugin = _plugin(serve(_recording(seen, {"content": "{}", "model": "m-1"})))
        install(plugin)
        service = AIService(plugins=AIPlugins.for_user(_user()))
        result = await service.generate_text("suggest an outfit", return_metadata=True)
        assert (result.content, result.model, result.endpoint) == ("{}", "m-1", plugin.name)
        assert seen[0].body["data"]["task"] == "outfits"

    def test_only_plugins_that_do_ai_work_and_are_switched_on_are_asked(self, install):
        url = "http://plugin.test/"
        on, off, rules = (
            _plugin(url),
            _plugin(url),
            _plugin(url, hooks=["outfit.check"]),
        )
        install(on, off, rules)
        chosen = AIPlugins.for_user(_user(disabled_plugins=[off.name])).plugins
        assert [plugin.name for plugin, _ in chosen] == [on.name]


@pytest.mark.asyncio
async def test_the_worker_asks_the_plugins_of_the_items_owner(
    db_session,
    session_maker,
    test_user,
    install,
    serve,  # noqa: F811
    photo,
):
    seen = []
    plugin = _plugin(serve(_recording(seen, {"content": json.dumps(TAGS)})))
    install(plugin)
    item = ClothingItem(user_id=test_user.id, type="unknown", image_path="gone.jpg")
    db_session.add(item)
    test_user.plugin_settings = {plugin.name: {"photo_model": "two"}}
    await db_session.commit()

    with (
        patch("app.workers.tagging.get_db_session", lambda ctx: session_maker()),
        patch("app.workers.tagging.emit_event", AsyncMock()),
    ):
        result = await tag_item_image({}, str(item.id), str(photo))
    assert result["status"] == "success", result
    await db_session.refresh(item)
    assert item.type == "sweater"
    assert {r.body["data"]["user_id"] for r in seen} == {str(test_user.id)}
    assert {r.body["data"]["settings"]["photo_model"] for r in seen} == {"two"}


class TestChatEndpoint:
    """POST /api/v1/ai/chat/completions, through which another plugin borrows the AI."""

    async def _key(self, client, auth_headers, scope: str) -> dict:
        response = await client.post(
            "/api/v1/auth/api-keys", headers=auth_headers, json={"name": "k", "scopes": [scope]}
        )
        return {"Authorization": f"Bearer {response.json()['token']}"}

    @pytest.mark.asyncio
    async def test_a_key_needs_the_permission(self, client, auth_headers):
        body = {"messages": [{"role": "user", "content": "hi"}]}
        reader = await self._key(client, auth_headers, "items:read")
        assert (await client.post(CHAT, headers=reader, json=body)).status_code == 401
        user = await self._key(client, auth_headers, "ai:use")
        assert (await client.get("/api/v1/items", headers=user)).status_code == 401
        assert (await client.get("/api/v1/plugins", headers=user)).status_code == 401

    @pytest.mark.asyncio
    async def test_the_accounts_plugin_answers_in_the_openai_format(
        self,
        client,
        auth_headers,
        install,
        serve,  # noqa: F811
    ):
        seen = []
        install(_plugin(serve(_recording(seen, {"content": '{"name": "Tee"}'}))))
        response = await client.post(
            CHAT,
            headers=await self._key(client, auth_headers, "ai:use"),
            json={
                "model": "anything",
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": "Name it, as JSON."},
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "This one"},
                            {"type": "image_url", "image_url": {"url": PIXEL, "detail": "low"}},
                        ],
                    },
                ],
            },
        )
        assert response.status_code == 200, response.text
        [choice] = response.json()["choices"]
        assert choice["message"] == {"role": "assistant", "content": '{"name": "Tee"}'}
        assert seen[0].body["data"]["task"] == "assistant"
        assert seen[0].body["data"]["json"] is True

    @pytest.mark.asyncio
    async def test_without_a_plugin_the_endpoint_answers(self, client, auth_headers, install):
        install()
        service_post = _endpoint("Tee")
        headers = await self._key(client, auth_headers, "ai:use")
        body = {
            "messages": [{"role": "user", "content": "Name it, as JSON"}],
            "response_format": {"type": "json_object"},
        }
        # The test client speaks httpx too, so the request is made before the patch applies to it.
        original = httpx.AsyncClient.post
        with service_post as endpoint:
            response = await original(client, CHAT, headers=headers, json=body)
        assert response.json()["choices"][0]["message"]["content"] == "Tee"
        assert endpoint.call_args.kwargs["json"]["response_format"] == {"type": "json_object"}

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "content",
        [
            [{"type": "image_url", "image_url": {"url": "http://192.168.0.1/secret.png"}}],
            [{"type": "image_url", "image_url": {"url": "file:///etc/passwd"}}],
            [{"type": "image_url", "image_url": {"url": PIXEL}}] * 6,
        ],
    )
    async def test_only_a_few_pictures_that_came_along_are_accepted(
        self, client, auth_headers, content
    ):
        response = await client.post(
            CHAT, headers=auth_headers, json={"messages": [{"role": "user", "content": content}]}
        )
        assert response.status_code == 422


def _claude_says(text: str, **overrides) -> dict:
    return {
        "id": "msg_1",
        "type": "message",
        "role": "assistant",
        "model": "claude-served",
        "content": [
            {"type": "thinking", "thinking": "", "signature": "s"},
            {"type": "text", "text": text},
        ],
        "stop_reason": "end_turn",
        "stop_sequence": None,
        "usage": {"input_tokens": 10, "output_tokens": 5},
        **overrides,
    }


class TestClaudePlugin:
    """The shipped Claude plugin over real HTTP, in front of a stand-in for the Claude API."""

    @pytest.fixture
    def claude_plugin(self, serve):  # noqa: F811
        anthropic = pytest.importorskip("anthropic")
        path = EXAMPLES / "claude-ai" / "plugin.py"
        if not path.exists():
            pytest.skip("examples are not available in this environment")
        spec = importlib.util.spec_from_file_location("claude_ai_example", path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)

        def start(claude_api: type[BaseHTTPRequestHandler] | None) -> PluginConfig:
            claude = None
            if claude_api:
                claude = module.Claude(
                    anthropic.Anthropic(
                        api_key="test", base_url=serve(claude_api).rstrip("/"), max_retries=0
                    )
                )
            handler = type("Started", (module.Handler,), {"secret": SECRET, "claude": claude})
            return _plugin(serve(handler), settings=[])

        return start

    async def _ask(self, plugin, task="photo", settings=None, **options):
        plugins = AIPlugins(user_id="u", plugins=((plugin, settings or {}),))
        messages = [
            {"role": "system", "content": "Be brief."},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "What is it?"},
                    {"type": "image_url", "image_url": {"url": PIXEL}},
                ],
            },
        ]
        return await plugins.complete(task, messages, **{"max_tokens": 50, **options})

    @pytest.mark.asyncio
    async def test_a_request_reaches_claude_in_its_own_format(self, claude_plugin):
        seen = []
        plugin = claude_plugin(_recording(seen, _claude_says("A tee")))
        answer = await self._ask(plugin)
        assert (answer.content, answer.model) == ("A tee", "claude-served")
        [request] = seen
        assert request.path == "/v1/messages"
        assert request.body == {
            "model": "claude-haiku-5-5",
            "max_tokens": 4096,
            "output_config": {"effort": "low"},
            "system": "Be brief.",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "What is it?"},
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/png",
                                "data": PIXEL.split(",")[1],
                            },
                        },
                    ],
                }
            ],
        }

    @pytest.mark.asyncio
    async def test_the_accounts_choice_decides_the_model(self, claude_plugin):
        seen = []
        plugin = claude_plugin(_recording(seen, _claude_says("ok")))
        chosen = {"photo_model": "claude-haiku-5-5", "outfits_model": "claude-opus-5-6"}
        await self._ask(plugin, "outfits", chosen, max_tokens=8000)
        assert seen[0].body["model"] == "claude-opus-5-6"
        assert seen[0].body["max_tokens"] == 8000

    @pytest.mark.asyncio
    async def test_json_comes_without_a_code_block(self, claude_plugin):
        seen = []
        plugin = claude_plugin(_recording(seen, _claude_says('```json\n{"a": 1}\n```')))
        answer = await self._ask(plugin, "assistant", as_json=True)
        assert answer.content == '{"a": 1}'
        assert "JSON only" in seen[0].body["system"]

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "reply",
        [
            401,
            402,
            429,
            529,
            _claude_says("no", stop_reason="refusal"),
            _claude_says('{"cut', stop_reason="max_tokens"),
            _claude_says(""),
        ],
    )
    async def test_no_usable_answer_leaves_it_to_the_app(self, claude_plugin, reply):
        assert await self._ask(claude_plugin(_recording([], reply))) is None

    @pytest.mark.asyncio
    async def test_without_a_key_it_leaves_it_to_the_app(self, claude_plugin):
        assert await self._ask(claude_plugin(None)) is None

    @pytest.mark.asyncio
    async def test_the_overview_shows_a_failure_until_claude_answers_again(
        self, claude_plugin, install, client, auth_headers
    ):
        class Api(_recording([], 402, _claude_says("ok"))):
            def do_GET(self):
                self.send_response(200)
                body = b'{"data": [], "has_more": false, "first_id": null, "last_id": null}'
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        plugin = claude_plugin(Api)

        async def status() -> str:
            install(plugin)
            response = await client.post("/api/v1/plugins/check", headers=auth_headers)
            return response.json()[0]["status"]

        assert await status() == "ok"
        assert await self._ask(plugin) is None
        assert await status() == "error"
        assert await self._ask(plugin)
        assert await status() == "ok"
