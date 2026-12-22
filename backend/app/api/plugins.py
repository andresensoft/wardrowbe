"""The plugins that apply to the signed-in user, with their switch and their settings."""

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import DbSession
from app.models.api_key import ApiKey
from app.models.user import User
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import PluginConfig, SettingOption, get_plugins
from app.plugins.health import PluginStatus, read_health
from app.services.suggestion_cache import clear_suggestions
from app.utils.auth import get_current_user
from app.utils.errors import CodedHTTPException
from app.utils.garment_vocabulary import OCCASIONS

router = APIRouter(prefix="/plugins", tags=["Plugins"])

HEALTH_MAX_AGE = timedelta(minutes=5)


class PluginSettingResponse(BaseModel):
    key: str
    title: str
    description: str | None
    value: str
    options: list[SettingOption]


class PluginResponse(BaseModel):
    name: str
    title: str
    description: str | None
    enabled: bool
    hooks: list[str]
    events: list[str]
    # What this user's working API keys for the plugin allow, together.
    scopes: list[str]
    status: PluginStatus | None
    status_since: datetime | None
    checked_at: datetime | None
    last_called_at: datetime | None
    settings_title: str | None
    settings: list[PluginSettingResponse]
    off_note: str | None
    failure_note: str | None


class PluginUpdate(BaseModel):
    enabled: bool | None = None
    settings: dict[str, str] = {}


def _available(user: User) -> list[PluginConfig]:
    return [p for p in get_plugins() if p.available_to(user.id, user.email)]


def _settings(plugin: PluginConfig, user: User) -> list[PluginSettingResponse]:
    chosen = plugin.settings_of(user.plugin_settings)
    return [
        PluginSettingResponse(
            key=s.key,
            title=s.title,
            description=s.description,
            value=chosen[s.key],
            options=list(s.options),
        )
        for s in plugin.settings
    ]


async def _ping(plugin: PluginConfig) -> None:
    try:
        await call_plugin(plugin, "ping", {})
    except PluginError:
        pass  # call_plugin has recorded it, and the overview shows it


async def _scopes_by_plugin(db: AsyncSession, user_id: UUID) -> dict[str, set[str]]:
    rows = await db.execute(
        select(ApiKey.plugin, ApiKey.scopes).where(
            ApiKey.user_id == user_id,
            ApiKey.plugin.is_not(None),
            ApiKey.revoked_at.is_(None),
            or_(ApiKey.expires_at.is_(None), ApiKey.expires_at > datetime.now(UTC)),
        )
    )
    scopes: dict[str, set[str]] = {}
    for plugin, key_scopes in rows:
        scopes.setdefault(plugin, set()).update(key_scopes)
    return scopes


async def _overview(
    db: AsyncSession, user: User, plugins: list[PluginConfig], max_age: timedelta
) -> list[PluginResponse]:
    async def state(plugin: PluginConfig):
        health, last_call = await read_health(plugin.name, user.id)
        stale = health is None or datetime.now(UTC) - health.checked_at >= max_age
        # A plugin that is switched off is left alone, even by the check.
        if stale and plugin.name not in user.disabled_plugins:
            await _ping(plugin)
            health, last_call = await read_health(plugin.name, user.id)
        return health, last_call

    scopes = await _scopes_by_plugin(db, user.id)
    states = await asyncio.gather(*(state(p) for p in plugins))
    return [
        PluginResponse(
            name=plugin.name,
            title=plugin.title or plugin.name,
            description=plugin.description,
            enabled=plugin.name not in user.disabled_plugins,
            hooks=sorted(plugin.hooks),
            events=sorted(plugin.events),
            scopes=sorted(scopes.get(plugin.name, ())),
            status=health.status if health else None,
            status_since=health.since if health else None,
            checked_at=health.checked_at if health else None,
            last_called_at=last_call,
            settings_title=plugin.settings_title,
            settings=_settings(plugin, user),
            off_note=plugin.off_note,
            failure_note=plugin.failure_note,
        )
        for plugin, (health, last_call) in zip(plugins, states, strict=True)
    ]


@router.get("", response_model=list[PluginResponse])
async def list_plugins(
    db: DbSession, current_user: Annotated[User, Depends(get_current_user)]
) -> list[PluginResponse]:
    return await _overview(db, current_user, _available(current_user), HEALTH_MAX_AGE)


@router.post("/check", response_model=list[PluginResponse])
async def check_plugins(
    db: DbSession, current_user: Annotated[User, Depends(get_current_user)]
) -> list[PluginResponse]:
    return await _overview(db, current_user, _available(current_user), timedelta(0))


@router.patch("/{name}", response_model=PluginResponse)
async def update_plugin(
    name: str,
    data: PluginUpdate,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> PluginResponse:
    plugin = next((p for p in _available(current_user) if p.name == name), None)
    if plugin is None:
        raise CodedHTTPException(status.HTTP_404_NOT_FOUND, "PLUGIN_NOT_FOUND", "Plugin not found")

    known = {setting.key: setting for setting in plugin.settings}
    if not all(key in known and known[key].accepts(value) for key, value in data.settings.items()):
        raise CodedHTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "PLUGIN_SETTING_INVALID",
            "The plugin does not offer this setting",
        )

    # Locked, so that two changes made at the same time are both kept.
    await db.refresh(current_user, ["disabled_plugins", "plugin_settings"], with_for_update=True)
    if data.enabled is not None:
        disabled = set(current_user.disabled_plugins) - {name}
        if not data.enabled:
            disabled.add(name)
        current_user.disabled_plugins = sorted(disabled)
    if data.settings:
        chosen = {**current_user.plugin_settings.get(name, {}), **data.settings}
        current_user.plugin_settings = {**current_user.plugin_settings, name: chosen}
    await db.commit()
    # Suggestions waiting in the cache were chosen under the previous rules.
    await asyncio.gather(*(clear_suggestions(current_user.id, o) for o in OCCASIONS))

    [response] = await _overview(db, current_user, [plugin], HEALTH_MAX_AGE)
    return response
