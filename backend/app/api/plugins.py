"""The plugins that apply to the signed-in user, with their switch and their settings."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, ConfigDict, StrictBool, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import DbSession
from app.models.api_key import ApiKey
from app.models.user import User
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import PluginConfig, SettingOption, SuggestedScope, get_plugins
from app.plugins.health import PluginStatus, read_health
from app.schemas.api_key import ApiKeyCreateRequest, PluginKeyRequest
from app.schemas.item import ItemFilterFields
from app.services.api_key_service import ApiKeyService
from app.services.item_service import ItemService
from app.services.suggestion_cache import clear_suggestions
from app.utils.auth import get_current_user
from app.utils.errors import CodedHTTPException
from app.utils.garment_vocabulary import OCCASIONS

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/plugins", tags=["Plugins"])

HEALTH_MAX_AGE = timedelta(minutes=5)


class PluginSettingResponse(BaseModel):
    key: str
    title: str
    description: str | None
    value: str
    options: list[SettingOption]


class PluginKeyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    scopes: list[str]
    expires_at: datetime | None


class PluginResponse(BaseModel):
    name: str
    title: str
    description: str | None
    enabled: bool
    # False for a plugin that is only an entry in the file, so there is nothing to reach.
    has_service: bool
    hooks: list[str]
    events: list[str]
    # The names of the buttons it adds above the wardrobe.
    quick_filters: list[str]
    # What this user's working API keys for the plugin allow, together.
    scopes: list[str]
    keys: list[PluginKeyResponse]
    key_scopes: list[SuggestedScope] | None
    status: PluginStatus | None
    status_since: datetime | None
    checked_at: datetime | None
    last_called_at: datetime | None
    settings_title: str | None
    settings: list[PluginSettingResponse]
    off_note: str | None
    failure_note: str | None


class QuickFilterResponse(BaseModel):
    id: str
    title: str
    types: list[str]
    name_contains: str | None
    name_excludes: str | None
    count: int


class PluginKeyCreated(BaseModel):
    plugin: PluginResponse
    # Only filled in when the plugin did not take the key, so that the person can enter it.
    token: str | None


class KeyReceipt(BaseModel):
    stored: StrictBool = False


class PluginUpdate(BaseModel):
    enabled: bool | None = None
    settings: dict[str, str] = {}


def _available(user: User) -> list[PluginConfig]:
    return [p for p in get_plugins() if p.available_to(user.id, user.email)]


def _find(name: str, user: User) -> PluginConfig:
    plugin = next((p for p in _available(user) if p.name == name), None)
    if plugin is None:
        raise CodedHTTPException(status.HTTP_404_NOT_FOUND, "PLUGIN_NOT_FOUND", "Plugin not found")
    return plugin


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


async def _hand_over(plugin: PluginConfig, user: User, token: str) -> bool:
    """Whether the plugin confirmed that it keeps the key.

    A 2xx status alone does not count, because plugins answer it to every type they don't know.
    """
    try:
        reply = await call_plugin(plugin, "key.created", {"user_id": str(user.id), "key": token})
        return KeyReceipt.model_validate_json(reply).stored
    except (PluginError, ValidationError) as e:
        # The error of a failed validation quotes the plugin's answer, which may repeat the key.
        logger.warning("Plugin %s did not take its API key: %s", plugin.name, type(e).__name__)
        return False


async def _overview(
    db: AsyncSession, user: User, plugins: list[PluginConfig], max_age: timedelta
) -> list[PluginResponse]:
    async def state(plugin: PluginConfig):
        health, last_call = await read_health(plugin.name, user.id)
        stale = health is None or datetime.now(UTC) - health.checked_at >= max_age
        # A plugin that is switched off is left alone, even by the check.
        if stale and plugin.has_service and plugin.name not in user.disabled_plugins:
            await _ping(plugin)
            health, last_call = await read_health(plugin.name, user.id)
        return health, last_call

    keys: dict[str | None, list[ApiKey]] = {}
    for key in await ApiKeyService(db).active_for_plugins(user.id):
        keys.setdefault(key.plugin, []).append(key)
    states = await asyncio.gather(*(state(p) for p in plugins))
    return [
        PluginResponse(
            name=plugin.name,
            title=plugin.title or plugin.name,
            description=plugin.description,
            enabled=plugin.name not in user.disabled_plugins,
            has_service=plugin.has_service,
            hooks=sorted(plugin.hooks),
            events=sorted(plugin.events),
            quick_filters=[quick_filter.title for quick_filter in plugin.quick_filters],
            scopes=sorted({s for key in keys.get(plugin.name, ()) for s in key.scopes}),
            keys=[PluginKeyResponse.model_validate(key) for key in keys.get(plugin.name, ())],
            key_scopes=None if plugin.key_scopes is None else list(plugin.key_scopes),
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


@router.get("/quick-filters", response_model=list[QuickFilterResponse])
async def list_quick_filters(
    db: DbSession, current_user: Annotated[User, Depends(get_current_user)]
) -> list[QuickFilterResponse]:
    """The buttons the switched-on plugins add above the wardrobe, in the order of the file."""
    offered = [
        (plugin, quick_filter)
        for plugin in get_plugins()
        if plugin.applies_to(current_user.id, current_user.email, current_user.disabled_plugins)
        for quick_filter in plugin.quick_filters
    ]
    counts = await ItemService(db).count_matching(
        current_user.id,
        [
            ItemFilterFields(
                types=list(quick_filter.types) or None,
                name_contains=quick_filter.name_contains,
                name_excludes=quick_filter.name_excludes,
            )
            for _, quick_filter in offered
        ],
    )
    return [
        QuickFilterResponse(
            id=f"{plugin.name}.{quick_filter.key}",
            title=quick_filter.title,
            types=list(quick_filter.types),
            name_contains=quick_filter.name_contains,
            name_excludes=quick_filter.name_excludes,
            count=count,
        )
        for (plugin, quick_filter), count in zip(offered, counts, strict=True)
    ]


@router.patch("/{name}", response_model=PluginResponse)
async def update_plugin(
    name: str,
    data: PluginUpdate,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> PluginResponse:
    plugin = _find(name, current_user)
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


@router.post("/{name}/key", response_model=PluginKeyCreated, status_code=status.HTTP_201_CREATED)
async def create_plugin_key(
    name: str,
    data: PluginKeyRequest,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> PluginKeyCreated:
    """Create the plugin's API key and hand it to the plugin."""
    plugin = _find(name, current_user)
    # Locked, so that a double click does not leave a second key behind.
    await db.refresh(current_user, ["disabled_plugins"], with_for_update=True)
    if name in current_user.disabled_plugins:
        raise CodedHTTPException(
            status.HTTP_409_CONFLICT, "PLUGIN_SWITCHED_OFF", "The plugin is switched off"
        )
    service = ApiKeyService(db)
    if any(key.plugin == name for key in await service.active_for_plugins(current_user.id)):
        raise CodedHTTPException(
            status.HTTP_409_CONFLICT, "PLUGIN_KEY_EXISTS", "The plugin already has an API key"
        )
    _, token = await service.create(
        current_user.id,
        ApiKeyCreateRequest(name=plugin.title or plugin.name, plugin=name, **data.model_dump()),
    )
    # Committed first, because the plugin may use the key at once.
    await db.commit()

    handed_over = await _hand_over(plugin, current_user, token)
    [response] = await _overview(db, current_user, [plugin], HEALTH_MAX_AGE)
    return PluginKeyCreated(plugin=response, token=None if handed_over else token)
