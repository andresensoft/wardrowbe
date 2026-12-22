import base64
from unittest.mock import patch

import pytest

from app.models.user import User
from app.plugins.config import PluginConfig
from app.plugins.outfit_rules import OutfitRules
from tests.test_plugins import _replying, serve  # noqa: F401
from tests.test_recommendation_service import _weather

SECRET = "whsec_" + base64.b64encode(b"k" * 32).decode()
KEYS = "/api/v1/auth/api-keys"


@pytest.fixture
def install(test_user):
    """Installs plugins under names no other test uses, because their state is kept in Redis."""
    patches = []

    def _install(*entries: dict) -> list[str]:
        plugins = tuple(
            PluginConfig(
                **{
                    "url": "http://127.0.0.1:1/",
                    "secret": SECRET,
                    **entry,
                    "name": f"{entry['name']}-{str(test_user.id)[:8]}",
                }
            )
            for entry in entries
        )
        for module in ("api.plugins", "api.api_keys", "plugins.outfit_rules"):
            patcher = patch(f"app.{module}.get_plugins", return_value=plugins)
            patcher.start()
            patches.append(patcher)
        return [plugin.name for plugin in plugins]

    yield _install
    for patcher in patches:
        patcher.stop()


async def _list(client, headers) -> list[dict]:
    response = await client.get("/api/v1/plugins", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def _switch(client, headers, name: str, enabled: bool):
    return await client.patch(f"/api/v1/plugins/{name}", headers=headers, json={"enabled": enabled})


async def _create_key(client, headers, plugin: str | None, scopes=("items:read",)):
    return await client.post(
        KEYS, headers=headers, json={"name": "k", "scopes": list(scopes), "plugin": plugin}
    )


class TestOverview:
    @pytest.mark.asyncio
    async def test_it_needs_a_login(self, client):
        assert (await client.get("/api/v1/plugins")).status_code == 401
        assert (await client.post("/api/v1/plugins/check")).status_code == 401
        assert (await client.patch("/api/v1/plugins/x", json={"enabled": False})).status_code == 401

    @pytest.mark.asyncio
    async def test_no_plugins_is_an_empty_list(self, client, auth_headers):
        assert await _list(client, auth_headers) == []

    @pytest.mark.asyncio
    async def test_it_tells_what_runs_without_address_or_secret(
        self,
        client,
        auth_headers,
        install,
        serve,  # noqa: F811
    ):
        up, down, refusing = install(
            {"name": "up", "title": "Rules", "url": serve(_replying()), "hooks": ["outfit.check"]},
            {"name": "down"},
            {"name": "refusing", "url": serve(_replying(status=401))},
        )
        response = await client.get("/api/v1/plugins", headers=auth_headers)
        plugins = {p["name"]: p for p in response.json()}
        assert plugins[up]["title"] == "Rules"
        assert plugins[up]["status"] == "ok"
        assert plugins[up]["hooks"] == ["outfit.check"]
        assert plugins[up]["last_called_at"] is None
        assert plugins[down]["title"] == down
        assert plugins[down]["status"] == "unreachable"
        assert plugins[refusing]["status"] == "error"
        assert "whsec_" not in response.text
        assert "127.0.0.1" not in response.text

    @pytest.mark.asyncio
    async def test_a_plugin_for_other_people_stays_hidden(self, client, auth_headers, install):
        [name] = install({"name": "theirs", "users": ["other@example.com"]})
        assert await _list(client, auth_headers) == []
        assert (await _switch(client, auth_headers, name, False)).status_code == 404
        assert (await _create_key(client, auth_headers, name)).status_code == 404

    @pytest.mark.asyncio
    async def test_a_recent_check_is_reused_until_asked_again(
        self,
        client,
        auth_headers,
        install,
        serve,  # noqa: F811
    ):
        calls = []
        install({"name": "up", "url": serve(_replying(before=lambda: calls.append(1)))})
        [first] = await _list(client, auth_headers)
        [second] = await _list(client, auth_headers)
        assert len(calls) == 1
        [third] = (await client.post("/api/v1/plugins/check", headers=auth_headers)).json()
        assert len(calls) == 2
        assert first["checked_at"] == second["checked_at"] < third["checked_at"]
        assert first["status_since"] == third["status_since"]


class TestSwitch:
    @pytest.mark.asyncio
    async def test_off_means_not_even_a_check_and_only_for_this_account(
        self,
        client,
        auth_headers,
        db_session,
        test_user,
        install,
        serve,  # noqa: F811
    ):
        calls = []
        url = serve(_replying(before=lambda: calls.append(1)))
        one, two = install(
            {"name": "one", "url": url, "hooks": ["outfit.check"]},
            {"name": "two", "url": url, "hooks": ["outfit.check"]},
        )
        response = await _switch(client, auth_headers, one, False)
        assert response.status_code == 200
        assert response.json()["enabled"] is False
        assert calls == []

        await client.post("/api/v1/plugins/check", headers=auth_headers)
        assert len(calls) == 1
        assert [p["enabled"] for p in await _list(client, auth_headers)] == [False, True]

        def asked(user) -> list[str]:
            rules = OutfitRules.for_user(
                user,
                occasion="casual",
                time_of_day="morning",
                day="2026-01-05",
                season="winter",
                weather=_weather(temp=5),
                required=set(),
            )
            return [p.name for p in rules.plugins]

        await db_session.refresh(test_user)
        assert asked(test_user) == [two]
        other = User(id=test_user.id, email="other@example.com", disabled_plugins=[])
        assert asked(other) == [one, two]

        assert (await _switch(client, auth_headers, one, True)).json()["enabled"] is True
        await db_session.refresh(test_user)
        assert test_user.disabled_plugins == []


def _setting(key: str) -> dict:
    options = [{"value": v, "title": v.title()} for v in ("small", "large")]
    return {"key": key, "title": key.title(), "options": options, "default": "small"}


class TestSettings:
    @pytest.mark.asyncio
    async def test_a_choice_is_kept_next_to_the_others_and_the_switch(
        self, client, auth_headers, db_session, test_user, install
    ):
        one, two = install(
            {"name": "one", "settings": [_setting("photos"), _setting("outfits")]},
            {"name": "two", "settings": [_setting("photos")]},
        )

        async def change(name, body):
            return await client.patch(f"/api/v1/plugins/{name}", headers=auth_headers, json=body)

        async def values() -> list[list[str]]:
            return [[s["value"] for s in p["settings"]] for p in await _list(client, auth_headers)]

        assert await values() == [["small", "small"], ["small"]]
        response = await change(one, {"settings": {"photos": "large"}})
        assert response.status_code == 200
        assert response.json()["enabled"] is True
        await change(one, {"settings": {"outfits": "large"}})
        await change(two, {"enabled": False})
        assert await values() == [["large", "large"], ["small"]]
        await db_session.refresh(test_user)
        assert test_user.disabled_plugins == [two]
        assert test_user.plugin_settings == {one: {"photos": "large", "outfits": "large"}}

    @pytest.mark.asyncio
    @pytest.mark.parametrize("settings", [{"photos": "huge"}, {"unknown": "small"}])
    async def test_only_what_the_plugin_offers_is_accepted(
        self, client, auth_headers, db_session, test_user, install, settings
    ):
        [name] = install({"name": "one", "settings": [_setting("photos")]})
        response = await client.patch(
            f"/api/v1/plugins/{name}", headers=auth_headers, json={"settings": settings}
        )
        assert response.status_code == 422
        assert response.json()["error_code"] == "PLUGIN_SETTING_INVALID"
        await db_session.refresh(test_user)
        assert test_user.plugin_settings == {}


class TestPluginKeys:
    @pytest.mark.asyncio
    async def test_a_key_shows_in_the_overview_and_pauses_with_its_plugin(
        self, client, auth_headers, install
    ):
        [name] = install({"name": "photos"})
        key = (await _create_key(client, auth_headers, name)).json()
        free = (await _create_key(client, auth_headers, None)).json()
        assert key["plugin"] == name

        async def reads_items(created) -> int:
            headers = {"Authorization": f"Bearer {created['token']}"}
            return (await client.get("/api/v1/items", headers=headers)).status_code

        assert (await _list(client, auth_headers))[0]["scopes"] == ["items:read"]
        assert await reads_items(key) == 200
        await _switch(client, auth_headers, name, False)
        assert await reads_items(key) == 401
        assert await reads_items(free) == 200
        await _switch(client, auth_headers, name, True)
        assert await reads_items(key) == 200

        await client.post(f"{KEYS}/{key['id']}/revoke", headers=auth_headers)
        assert (await _list(client, auth_headers))[0]["scopes"] == []

    @pytest.mark.asyncio
    async def test_an_existing_key_can_be_assigned_and_released(
        self, client, auth_headers, install
    ):
        [name] = install({"name": "photos"})
        key = (await _create_key(client, auth_headers, None)).json()

        async def assign(plugin):
            return await client.patch(
                f"{KEYS}/{key['id']}", headers=auth_headers, json={"plugin": plugin}
            )

        assert (await assign(name)).json()["plugin"] == name
        assert (await assign("no-such-plugin")).status_code == 404
        assert (await assign(None)).json()["plugin"] is None

    @pytest.mark.asyncio
    async def test_a_key_cannot_reach_the_switch(self, client, auth_headers, install):
        [name] = install({"name": "photos"})
        key = (await _create_key(client, auth_headers, name)).json()
        headers = {"Authorization": f"Bearer {key['token']}"}
        assert (await client.get("/api/v1/plugins", headers=headers)).status_code == 401
        assert (await _switch(client, headers, name, True)).status_code == 401
