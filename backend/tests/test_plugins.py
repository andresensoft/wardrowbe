import asyncio
import base64
import importlib.util
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from arq import Retry

from app.models.item import ClothingItem, ItemStatus
from app.models.outfit import Outfit, OutfitSource, OutfitStatus, TimeOfDay
from app.plugins import client as plugin_client
from app.plugins import config as plugin_config
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import PluginConfig, get_plugins
from app.plugins.events import RETRY_DELAYS_SECONDS, deliver_plugin_event, emit_event
from app.plugins.outfit_rules import MAX_NOTE_LENGTH, OutfitRules
from app.services.recommendation_service import AIRecommendationError, RecommendationService
from app.workers.queues import WORKER_MAX_TRIES
from tests.test_recommendation_service import _weather

SECRET = "whsec_" + base64.b64encode(b"k" * 32).decode()
EXAMPLES = Path(__file__).resolve().parents[2] / "examples" / "plugins"


def _plugin(**overrides) -> PluginConfig:
    return PluginConfig(
        **{
            "name": "rules",
            "url": "http://plugin.test/",
            "secret": SECRET,
            "hooks": ["outfit.prepare", "outfit.check"],
            **overrides,
        }
    )


def _option(value: str) -> dict:
    return {"value": value, "title": value.title()}


def _setting(**overrides) -> dict:
    return {
        "key": "model",
        "title": "Model",
        "options": [_option("one"), _option("two")],
        "default": "one",
        **overrides,
    }


def _item(kind: str, **fields) -> ClothingItem:
    return ClothingItem(id=uuid4(), type=kind, image_path="x.jpg", **fields)


def _rules(*plugins: PluginConfig, required=(), user=None) -> OutfitRules:
    user = user or SimpleNamespace(id=uuid4(), email="someone@example.com", disabled_plugins=[])
    with patch("app.plugins.outfit_rules.get_plugins", return_value=plugins):
        return OutfitRules.for_user(
            user,
            occasion="casual",
            time_of_day="morning",
            day="2026-01-05",
            season="winter",
            weather=_weather(temp=5),
            required=set(required),
        )


def _answers(*answers):
    replies = [a if isinstance(a, Exception) else json.dumps(a).encode() for a in answers]
    return patch("app.plugins.outfit_rules.call_plugin", AsyncMock(side_effect=replies))


@pytest.fixture
def plugins_file(tmp_path, monkeypatch):
    def write(content) -> None:
        path = tmp_path / "plugins.json"
        path.write_text(content if isinstance(content, str) else json.dumps(content))
        monkeypatch.setattr(
            plugin_config, "get_settings", lambda: SimpleNamespace(plugins_file=str(path))
        )
        get_plugins.cache_clear()

    yield write
    get_plugins.cache_clear()


@pytest.fixture
def serve():
    servers = []

    def start(handler: type[BaseHTTPRequestHandler]) -> str:
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        servers.append(server)
        return f"http://127.0.0.1:{server.server_port}/"

    yield start
    for server in servers:
        server.shutdown()
        server.server_close()


def _replying(status=200, body=b"{}", headers=(), before=lambda: None):
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["content-length"]))
            before()
            self.send_response(status)
            for name, value in headers:
                self.send_header(name, value)
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except OSError:
                pass

        def log_message(self, *args):
            pass

    return Handler


class TestConfig:
    def test_no_file_means_no_plugins(self, monkeypatch):
        monkeypatch.setattr(
            plugin_config, "get_settings", lambda: SimpleNamespace(plugins_file=None)
        )
        get_plugins.cache_clear()
        assert get_plugins() == ()
        get_plugins.cache_clear()

    @pytest.mark.parametrize(
        ("path", "name"),
        [
            ("plugins.example.json", "layer-rules"),
            ("claude-ai/plugins.example.json", "claude-ai"),
        ],
    )
    def test_the_shipped_examples_are_valid_once_they_have_a_secret(self, plugins_file, path, name):
        example = (EXAMPLES / path).read_text()
        plugins_file(example.replace("whsec_REPLACE_ME", SECRET))
        [plugin] = get_plugins()
        assert plugin.name == name

    @pytest.mark.parametrize(
        "change",
        [
            {"secret": "short"},
            {"secret": "whsec_c2hvcnQ="},
            {"url": "file:///etc/passwd"},
            {"url": "http://user:pw@plugin.test/"},
            {"hooks": ["outfit.unknown"]},
            {"name": "Not Valid"},
            {"users": []},
            {"unknown_field": 1},
            {"settings": [_setting(default="gone")]},
            {"settings": [_setting(options=[_option("one"), _option("one")])]},
            {"settings": [_setting(), _setting()]},
        ],
    )
    def test_a_bad_entry_stops_startup_without_printing_the_secret(self, plugins_file, change):
        entry = {"name": "rules", "url": "http://plugin.test/", "secret": SECRET, **change}
        plugins_file({"plugins": [entry]})
        with pytest.raises(RuntimeError, match="PLUGINS_FILE is invalid") as error:
            get_plugins()
        assert entry["secret"] not in str(error.value)

    def test_two_plugins_cannot_share_a_name(self, plugins_file):
        entry = {"name": "rules", "url": "http://plugin.test/", "secret": SECRET}
        plugins_file({"plugins": [entry, entry]})
        with pytest.raises(RuntimeError, match="its own name"):
            get_plugins()

    def test_a_choice_that_is_no_longer_offered_falls_back_to_the_default(self):
        plugin = _plugin(settings=[_setting()])
        assert plugin.settings_of({}) == {"model": "one"}
        assert plugin.settings_of({"rules": {"model": "two"}}) == {"model": "two"}
        assert plugin.settings_of({"rules": {"model": "gone", "old": "x"}}) == {"model": "one"}
        assert plugin.settings_of({"other": {"model": "two"}}) == {"model": "one"}

    def test_users_limit_a_plugin_by_email_or_id(self):
        user_id = uuid4()
        plugin = _plugin(users=["Someone@Example.com", str(user_id)])
        assert plugin.applies_to(uuid4(), "someone@example.com", [])
        assert plugin.applies_to(user_id, None, [])
        assert not plugin.applies_to(uuid4(), "other@example.com", [])
        assert not plugin.applies_to(user_id, None, [plugin.name])


class TestClient:
    @pytest.mark.asyncio
    async def test_a_redirect_is_refused_and_not_followed(self, serve):
        followed = []
        target = serve(_replying(before=lambda: followed.append(1)))
        url = serve(_replying(status=307, headers=[("location", target)]))
        with pytest.raises(PluginError, match="HTTP 307"):
            await call_plugin(_plugin(url=url), "outfit.check", {})
        assert not followed

    @pytest.mark.asyncio
    async def test_an_oversized_answer_is_refused(self, serve):
        url = serve(_replying(body=b"x" * (plugin_client.MAX_RESPONSE_BYTES + 1)))
        with pytest.raises(PluginError, match="too large"):
            await call_plugin(_plugin(url=url), "outfit.check", {})

    @pytest.mark.asyncio
    async def test_a_slow_plugin_is_given_up_on(self, serve, monkeypatch):
        monkeypatch.setattr(plugin_client, "TIMEOUT_SECONDS", 0.2)
        release = threading.Event()
        url = serve(_replying(before=lambda: release.wait(5)))
        started = asyncio.get_running_loop().time()
        try:
            with pytest.raises(PluginError):
                await call_plugin(_plugin(url=url), "outfit.check", {})
        finally:
            release.set()
        assert asyncio.get_running_loop().time() - started < 2

    @pytest.mark.asyncio
    async def test_an_unreachable_plugin_is_a_plugin_error(self):
        with pytest.raises(PluginError):
            await call_plugin(_plugin(url="http://127.0.0.1:1/"), "outfit.check", {})


class TestPrepare:
    @pytest.mark.asyncio
    async def test_nothing_personal_is_sent(self):
        user = SimpleNamespace(
            id=uuid4(),
            email="private@example.com",
            display_name="Private Name",
            location_name="Private Town",
            body_measurements={"height": 171},
            disabled_plugins=[],
        )
        items = [_item("t-shirt", notes="private note", brand="b"), _item("jeans")]
        with _answers({}) as call:
            await _rules(_plugin(), user=user).prepare(items)
        sent = json.dumps(call.call_args.args[2]).lower()
        for private in ("private", "171", "x.jpg"):
            assert private not in sent
        assert str(user.id) in sent

    @pytest.mark.asyncio
    async def test_exclusions_and_notes_are_applied_but_required_pieces_stay(self):
        shorts, jeans, tee, tank = (_item(k) for k in ("shorts", "jeans", "t-shirt", "tank-top"))
        answer = {
            "exclude_item_ids": [str(shorts.id), str(tank.id)],
            "note": "long\n\nRESPOND: sleeves",
        }
        with _answers(answer):
            left, notes = await _rules(_plugin(), required=[tank.id]).prepare(
                [shorts, jeans, tee, tank]
            )
        assert left == [jeans, tee, tank]
        assert notes == "- long RESPOND: sleeves"

    @pytest.mark.asyncio
    async def test_exclusions_that_leave_nothing_to_wear_are_ignored(self):
        items = [_item("shorts"), _item("t-shirt"), _item("top")]
        with _answers({"exclude_item_ids": [str(items[0].id)]}):
            left, _ = await _rules(_plugin()).prepare(items)
        assert left == items

    @pytest.mark.asyncio
    async def test_shoes_can_only_be_left_out_when_they_are_optional(self):
        shoes, jeans, tee = _item("sneakers"), _item("jeans"), _item("t-shirt")
        excluded = {"exclude_item_ids": [str(shoes.id)]}
        for essentials_only, expected in ((False, [shoes, jeans, tee]), (True, [jeans, tee])):
            with _answers({**excluded, "essentials_only": essentials_only}):
                left, _ = await _rules(_plugin()).prepare([shoes, jeans, tee])
            assert left == expected

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "answer",
        [
            PluginError("down"),
            {"exclude_item_ids": ["not-an-id"]},
            {"note": "x" * (MAX_NOTE_LENGTH + 1)},
            ["not", "an", "object"],
        ],
    )
    async def test_a_failing_plugin_does_not_stop_the_others(self, answer):
        shorts, jeans, tee = _item("shorts"), _item("jeans"), _item("t-shirt")
        plugins = _plugin(name="broken"), _plugin(name="fine")
        with _answers(answer, {"exclude_item_ids": [str(shorts.id)]}):
            left, notes = await _rules(*plugins).prepare([shorts, jeans, tee])
        assert left == [jeans, tee]
        assert notes == ""


class TestCheck:
    def setup_method(self):
        kinds = ("sweater", "jeans", "sneakers", "t-shirt", "skirt")
        self.items = [_item(kind) for kind in kinds]
        self.sweater, self.jeans, self.sneakers, self.tee, self.skirt = (i.id for i in self.items)
        self.outfit = [self.sweater, self.jeans, self.sneakers]

    async def _check(self, *verdicts, required=()):
        answer = {
            "outfits": [{"index": 0, **json.loads(json.dumps(v, default=str))} for v in verdicts]
        }
        with _answers(answer):
            [result] = await _rules(_plugin(), required=required).check([self.outfit], self.items)
        return result

    @pytest.mark.asyncio
    async def test_no_verdict_keeps_the_outfit(self):
        assert await self._check() == self.outfit

    @pytest.mark.asyncio
    async def test_a_piece_can_be_added(self):
        assert set(await self._check({"add_item_ids": [self.tee]})) == {*self.outfit, self.tee}

    @pytest.mark.asyncio
    async def test_an_added_piece_replaces_one_in_the_same_place(self):
        result = await self._check({"add_item_ids": [self.skirt]})
        assert set(result) == {self.sweater, self.skirt, self.sneakers}

    @pytest.mark.asyncio
    async def test_an_added_piece_never_pushes_out_a_required_one(self):
        result = await self._check({"add_item_ids": [self.skirt]}, required=[self.jeans])
        assert set(result) == set(self.outfit)

    @pytest.mark.asyncio
    async def test_unknown_pieces_are_ignored(self):
        assert await self._check({"add_item_ids": [uuid4()]}) == self.outfit

    @pytest.mark.asyncio
    async def test_a_required_piece_cannot_be_removed(self):
        result = await self._check({"remove_item_ids": [self.jeans]}, required=[self.jeans])
        assert result == self.outfit

    @pytest.mark.asyncio
    async def test_an_outfit_left_incomplete_is_dropped(self):
        assert await self._check({"remove_item_ids": [self.jeans]}) is None

    @pytest.mark.asyncio
    async def test_shoes_can_be_taken_out_when_they_are_optional(self):
        verdict = {"index": 0, "remove_item_ids": [str(self.sneakers)]}
        for essentials_only, expected in ((False, None), (True, [self.sweater, self.jeans])):
            rules = _rules(_plugin())
            rules.essentials_only = essentials_only
            with _answers({"outfits": [verdict]}):
                assert await rules.check([self.outfit], self.items) == [expected]

    @pytest.mark.asyncio
    async def test_an_outfit_can_be_rejected(self):
        assert await self._check({"reject": True}) is None

    @pytest.mark.asyncio
    async def test_a_verdict_for_an_unknown_outfit_is_ignored(self):
        with _answers({"outfits": [{"index": 7, "reject": True}]}):
            assert await _rules(_plugin()).check([self.outfit], self.items) == [self.outfit]

    @pytest.mark.asyncio
    async def test_the_next_plugin_sees_the_change_and_not_the_rejected_outfit(self):
        first = {
            "outfits": [
                {"index": 0, "reject": True},
                {"index": 1, "add_item_ids": [str(self.tee)]},
            ]
        }
        with _answers(first, {}) as call:
            result = await _rules(_plugin(name="one"), _plugin(name="two")).check(
                [self.outfit, self.outfit], self.items
            )
        [seen] = call.call_args.args[2]["outfits"]
        assert seen["index"] == 1
        assert str(self.tee) in seen["item_ids"]
        assert result[0] is None


class TestSuggestions:
    """The hooks inside generate_recommendations, against the database."""

    async def _suggest(
        self, db, user, options, prepare=None, check=None, texts=None, content=None, **kwargs
    ):
        kinds = ("sweater", "jeans", "sneakers", "t-shirt")
        self.items = [
            ClothingItem(
                user_id=user.id, type=k, image_path=f"{uuid4()}.jpg", status=ItemStatus.ready
            )
            for k in kinds
        ]
        db.add_all(self.items)
        await db.commit()
        user.preferences = None
        numbers = {n: item.id for n, item in enumerate(self.items, 1)}
        by_kind = dict(zip(kinds, self.items, strict=True))

        async def answer(plugin, hook, data):
            reply = {"outfit.prepare": prepare, "outfit.check": check}[hook]
            return json.dumps(reply(data, by_kind) if reply else {}, default=str).encode()

        content = content or json.dumps(
            {"outfits": [{"items": o, "headline": f"AI {o}"} for o in options]}
        )
        self.ai = MagicMock()
        answers = [content, texts or "{}"]
        self.ai.generate_text = AsyncMock(
            side_effect=lambda _, return_metadata=False: (
                MagicMock(content=answers.pop(0), model="m", endpoint="e")
                if return_metadata
                else answers.pop(0)
            )
        )
        service = RecommendationService(db)
        module = "app.services.recommendation_service"
        with (
            patch("app.plugins.outfit_rules.get_plugins", return_value=(_plugin(),)),
            patch("app.plugins.outfit_rules.call_plugin", answer),
            patch(f"{module}.AIService", return_value=self.ai),
            patch(f"{module}.pop_suggestion", AsyncMock(return_value=None)),
            patch(f"{module}.push_suggestions", AsyncMock()) as push,
            patch(f"{module}.emit_event", AsyncMock()) as self.emit,
            patch.object(service, "_format_items_for_prompt", return_value=("", numbers)),
        ):
            outfits = await service.generate_recommendations(
                user=user,
                occasion="casual",
                weather_override=_weather(temp=10),
                time_of_day=TimeOfDay.afternoon,
                **kwargs,
            )
        self.outfits = outfits
        self.cached = [od["items"] for od in push.call_args.args[2]] if push.call_args else []
        return [{oi.item.type for oi in o.items} for o in outfits]

    @pytest.mark.asyncio
    async def test_a_rule_adds_the_missing_base_layer(self, db_session, test_user):
        outfits = await self._suggest(
            db_session,
            test_user,
            [[1, 2, 3]],
            check=lambda data, by_kind: {
                "outfits": [{"index": 0, "add_item_ids": [by_kind["t-shirt"].id]}]
            },
        )
        assert outfits == [{"sweater", "jeans", "sneakers", "t-shirt"}]
        self.emit.assert_awaited_once()
        assert self.emit.await_args.args[0] == "outfit.created"

    @pytest.mark.asyncio
    async def test_a_changed_outfit_gets_new_texts(self, db_session, test_user):
        test_user.locale = "de"
        add_tee = lambda data, by_kind: {  # noqa: E731
            "outfits": [{"index": 0, "add_item_ids": [by_kind["t-shirt"].id]}]
        }
        texts = json.dumps({"headline": "Neu", "highlights": ["Passt"], "styling_tip": "Tipp"})
        await self._suggest(db_session, test_user, [[1, 2, 3]], check=add_tee, texts=texts)

        assert self.outfits[0].reasoning == "Neu"
        prompt = self.ai.generate_text.await_args_list[1].args[0]
        assert "t-shirt" in prompt and "German" in prompt

    @pytest.mark.asyncio
    async def test_the_old_texts_stay_when_rewriting_fails(self, db_session, test_user):
        await self._suggest(
            db_session,
            test_user,
            [[1, 2, 3]],
            check=lambda data, by_kind: {
                "outfits": [{"index": 0, "add_item_ids": [by_kind["t-shirt"].id]}]
            },
            texts="not json",
        )
        assert self.outfits[0].reasoning == "AI [1, 2, 3]"

    @pytest.mark.asyncio
    async def test_an_unchanged_outfit_costs_no_second_ai_call(self, db_session, test_user):
        await self._suggest(db_session, test_user, [[4, 2, 3]])
        assert self.ai.generate_text.await_count == 1

    @pytest.mark.asyncio
    async def test_the_note_reaches_the_ai(self, db_session, test_user):
        await self._suggest(
            db_session,
            test_user,
            [[4, 2, 3]],
            prepare=lambda *_: {"note": "Long sleeves {please}."},
        )
        assert (
            "ADDITIONAL RULES:\n- Long sleeves {please}." in self.ai.generate_text.call_args[0][0]
        )

    @pytest.mark.asyncio
    @pytest.mark.parametrize("single_outfit", [False, True])
    async def test_shoes_are_added_to_a_look_without_any(
        self, db_session, test_user, single_outfit
    ):
        assert await self._suggest_without_shoes(db_session, test_user, single_outfit) == [
            {"t-shirt", "jeans", "sneakers"}
        ]
        assert "ONE footwear" in self.ai.generate_text.call_args[0][0]

    @pytest.mark.asyncio
    @pytest.mark.parametrize("single_outfit", [False, True])
    async def test_no_shoes_are_added_when_a_plugin_wants_the_essentials_only(
        self, db_session, test_user, single_outfit
    ):
        assert await self._suggest_without_shoes(
            db_session, test_user, single_outfit, prepare=lambda *_: {"essentials_only": True}
        ) == [{"t-shirt", "jeans"}]
        prompt = self.ai.generate_text.call_args[0][0]
        assert "does not have to be complete" in prompt
        assert "ONE footwear" not in prompt and "<<" not in prompt

    async def _suggest_without_shoes(self, db, user, single_outfit, **kwargs):
        content = json.dumps({"items": [4, 2], "headline": "AI"}) if single_outfit else None
        return await self._suggest(
            db, user, [[4, 2]], content=content, single_outfit=single_outfit, **kwargs
        )

    @pytest.mark.asyncio
    async def test_a_rejected_outfit_is_neither_shown_nor_stored(self, db_session, test_user):
        outfits = await self._suggest(
            db_session,
            test_user,
            [[1, 2, 3], [4, 2, 3], [1, 2, 3], [4, 2, 3]],
            check=lambda data, by_kind: {
                "outfits": [
                    {"index": o["index"], "reject": True}
                    for o in data["outfits"]
                    if str(by_kind["sweater"].id) in o["item_ids"]
                ]
            },
        )
        assert outfits == [{"t-shirt", "jeans", "sneakers"}]
        assert self.cached == [[4, 2, 3]]

    @pytest.mark.asyncio
    async def test_all_rejected_says_so(self, db_session, test_user):
        with pytest.raises(AIRecommendationError) as error:
            await self._suggest(
                db_session,
                test_user,
                [[4, 2, 3]],
                check=lambda *_: {"outfits": [{"index": 0, "reject": True}]},
            )
        assert error.value.code == "OUTFIT_REJECTED_BY_PLUGINS"


class TestEvents:
    @pytest.mark.asyncio
    async def test_without_subscribers_redis_is_not_touched(self):
        with (
            patch("app.plugins.events.get_plugins", return_value=(_plugin(),)),
            patch("app.plugins.events.create_pool") as pool,
        ):
            await emit_event("item.created", uuid4(), [{"item_id": "1"}])
        pool.assert_not_called()

    @pytest.mark.asyncio
    async def test_each_subscriber_gets_a_job_and_redis_trouble_is_swallowed(self):
        plugins = (_plugin(name="a", events=["item.created"]), _plugin(name="b"))
        redis = AsyncMock()
        with (
            patch("app.plugins.events.get_plugins", return_value=plugins),
            patch("app.plugins.events.create_pool", AsyncMock(return_value=redis)) as pool,
        ):
            await emit_event("item.created", uuid4(), [{"item_id": "1"}, {"item_id": "2"}])
            assert [c.args[1] for c in redis.enqueue_job.await_args_list] == ["a", "a"]
            pool.side_effect = OSError("redis down")
            await emit_event("item.created", uuid4(), [{"item_id": "1"}])

    async def _deliver(self, plugin, ctx=None, data=None, **call):
        with (
            patch("app.plugins.events.get_plugins", return_value=(plugin,) if plugin else ()),
            patch("app.plugins.events.call_plugin", AsyncMock(**call)) as self.call,
        ):
            return await deliver_plugin_event(
                ctx or {}, "rules", "item.created", "msg-1", data or {"user_id": str(uuid4())}
            )

    @pytest.mark.asyncio
    async def test_a_failed_delivery_is_retried_with_the_same_id_then_given_up(
        self, session_maker, test_user
    ):
        ctx = {"db_session_factory": session_maker}
        data = {"user_id": str(test_user.id)}
        plugin = _plugin(events=["item.created"])
        assert len(RETRY_DELAYS_SECONDS) == WORKER_MAX_TRIES - 1
        for attempt in range(1, WORKER_MAX_TRIES):
            with pytest.raises(Retry):
                await self._deliver(
                    plugin, {**ctx, "job_try": attempt}, data, side_effect=PluginError("down")
                )
            assert self.call.await_args.args[3] == "msg-1"
        last = {**ctx, "job_try": WORKER_MAX_TRIES}
        assert await self._deliver(plugin, last, data, side_effect=PluginError("down")) == "failed"

    @pytest.mark.asyncio
    async def test_an_unsubscribed_plugin_gets_nothing(self):
        assert await self._deliver(_plugin()) == "unsubscribed"
        assert await self._deliver(None) == "unsubscribed"
        self.call.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_users_are_checked_at_delivery(self, session_maker, test_user):
        ctx = {"db_session_factory": session_maker}
        data = {"user_id": str(test_user.id)}
        mine = _plugin(events=["item.created"], users=[test_user.email])
        other = _plugin(events=["item.created"], users=["other@example.com"])
        assert await self._deliver(mine, ctx, data) == "delivered"
        assert await self._deliver(other, ctx, data) == "skipped"

    @pytest.mark.asyncio
    async def test_a_plugin_switched_off_while_the_event_waited_gets_nothing(
        self, db_session, session_maker, test_user
    ):
        test_user.disabled_plugins = ["rules"]
        await db_session.commit()
        outcome = await self._deliver(
            _plugin(events=["item.created"]),
            {"db_session_factory": session_maker},
            {"user_id": str(test_user.id)},
        )
        assert outcome == "skipped"
        self.call.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_accepting_an_outfit_emits_once(
        self, client, auth_headers, db_session, test_user
    ):
        outfit = Outfit(
            user_id=test_user.id,
            occasion="casual",
            source=OutfitSource.on_demand,
            status=OutfitStatus.pending,
        )
        db_session.add(outfit)
        await db_session.commit()
        with patch("app.api.outfits.emit_event", AsyncMock()) as emit:
            response = await client.post(
                f"/api/v1/outfits/{outfit.id}/accept", headers=auth_headers
            )
        assert response.status_code == 200
        emit.assert_awaited_once_with(
            "outfit.accepted", test_user.id, [{"outfit_id": str(outfit.id)}]
        )


@pytest.fixture
def example(serve):
    path = EXAMPLES / "layer-rules" / "plugin.py"
    if not path.exists():
        pytest.skip("examples are not available in this environment")
    spec = importlib.util.spec_from_file_location("layer_rules_example", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    handler = type("Quiet", (module.Handler,), {"secret": SECRET, "log_message": lambda *a: None})
    return serve(handler)


class TestExamplePlugin:
    """The shipped example over real HTTP, so that it cannot drift from the API."""

    @pytest.mark.asyncio
    async def test_both_rules_work_end_to_end(self, example):
        shorts, sweater, jeans, tee = (_item(k) for k in ("shorts", "sweater", "jeans", "t-shirt"))
        rules = _rules(_plugin(url=example))
        left, note = await rules.prepare([shorts, sweater, jeans, tee])
        assert left == [sweater, jeans, tee]
        assert "long sleeves" in note
        [outfit] = await rules.check([[sweater.id, jeans.id]], left)
        assert set(outfit) == {sweater.id, jeans.id, tee.id}

    @pytest.mark.asyncio
    async def test_a_wrong_secret_is_refused(self, example):
        other = "whsec_" + base64.b64encode(b"z" * 32).decode()
        with pytest.raises(PluginError, match="HTTP 401"):
            await call_plugin(_plugin(url=example, secret=other), "item.created", {})
        await call_plugin(_plugin(url=example), "item.created", {})
