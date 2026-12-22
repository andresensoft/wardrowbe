"""What the last calls to a plugin showed, kept in Redis for the overview in the settings."""

import logging
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.utils.redis_lock import get_redis

logger = logging.getLogger(__name__)

PluginStatus = Literal["ok", "unreachable", "error"]

HEALTH_TTL_SECONDS = 30 * 24 * 3600


class PluginHealth(BaseModel):
    status: PluginStatus
    # When this status began, so that an outage can be dated.
    since: datetime
    checked_at: datetime


def _health_key(name: str) -> str:
    return f"plugin:health:{name}"


def _last_call_key(name: str, user_id: UUID | str) -> str:
    return f"plugin:last-call:{name}:{user_id}"


async def record_call(name: str, status: PluginStatus, user_id: str | None) -> None:
    """Remember a call. It never raises: the call itself matters more than its record."""
    now = datetime.now(UTC)
    try:
        redis = await get_redis()
        previous = await redis.get(_health_key(name))
        since = now
        if previous:
            health = PluginHealth.model_validate_json(previous)
            if health.status == status:
                since = health.since
        health = PluginHealth(status=status, since=since, checked_at=now)
        await redis.set(_health_key(name), health.model_dump_json(), ex=HEALTH_TTL_SECONDS)
        if user_id and status == "ok":
            await redis.set(_last_call_key(name, user_id), now.isoformat(), ex=HEALTH_TTL_SECONDS)
    except Exception as e:
        logger.warning("Could not record the state of plugin %s: %s", name, type(e).__name__)


async def read_health(name: str, user_id: UUID) -> tuple[PluginHealth | None, datetime | None]:
    """The plugin's state and when it last answered a call for this user."""
    try:
        redis = await get_redis()
        health, last_call = await redis.mget(_health_key(name), _last_call_key(name, user_id))
        return (
            PluginHealth.model_validate_json(health) if health else None,
            datetime.fromisoformat(last_call) if last_call else None,
        )
    except Exception as e:
        logger.warning("Could not read the state of plugin %s: %s", name, type(e).__name__)
        return None, None
