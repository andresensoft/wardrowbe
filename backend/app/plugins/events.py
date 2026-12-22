import logging
from collections.abc import Iterable
from datetime import UTC, datetime
from uuid import UUID, uuid4

from arq import Retry, create_pool
from sqlalchemy import select

from app.models.user import User
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import EventName, get_plugins
from app.workers.db import get_db_session
from app.workers.queues import TAGGING_QUEUE
from app.workers.settings import get_redis_settings

logger = logging.getLogger(__name__)

# One wait between each of the worker's tries. The last is long enough to outlast a plugin update.
RETRY_DELAYS_SECONDS = (60, 900)


async def emit_event(event: EventName, user_id: UUID, payloads: Iterable[dict[str, str]]) -> None:
    """Queue one event per payload for every subscribed plugin.

    Call it after the commit, because a plugin may look the ids up at once. It never raises:
    the change it reports has already happened.
    """
    subscribers = [p.name for p in get_plugins() if event in p.events]
    payloads = list(payloads)
    if not subscribers or not payloads:
        return
    try:
        redis = await create_pool(get_redis_settings())
        try:
            for payload in payloads:
                data = {
                    "user_id": str(user_id),
                    "occurred_at": datetime.now(UTC).isoformat(),
                    **payload,
                }
                for name in subscribers:
                    await redis.enqueue_job(
                        "deliver_plugin_event",
                        name,
                        event,
                        str(uuid4()),
                        data,
                        _queue_name=TAGGING_QUEUE,
                    )
        finally:
            await redis.aclose()
    except Exception as e:
        logger.error("Could not queue %s for plugins: %s", event, e)


async def deliver_plugin_event(
    ctx: dict, plugin_name: str, event: EventName, message_id: str, data: dict[str, str]
) -> str:
    # Looked up again, because the operator may have removed the plugin or its subscription
    # while the job waited.
    plugin = next((p for p in get_plugins() if p.name == plugin_name), None)
    if plugin is None or event not in plugin.events:
        return "unsubscribed"

    if plugin.users is not None:
        db = get_db_session(ctx)
        try:
            email = await db.scalar(select(User.email).where(User.id == UUID(data["user_id"])))
        finally:
            await db.close()
        if not plugin.applies_to(data["user_id"], email):
            return "skipped"

    try:
        await call_plugin(plugin, event, data, message_id)
    except PluginError as e:
        attempt = ctx.get("job_try", 1)
        if attempt > len(RETRY_DELAYS_SECONDS):
            logger.error("Plugin %s missed %s for good: %s", plugin_name, event, e)
            return "failed"
        logger.warning("Plugin %s did not take %s, retrying: %s", plugin_name, event, e)
        raise Retry(defer=RETRY_DELAYS_SECONDS[attempt - 1]) from None
    return "delivered"
