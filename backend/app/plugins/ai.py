"""Plugins that answer the app's AI requests in place of the configured AI endpoints."""

import logging
from dataclasses import dataclass
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints, ValidationError

from app.config import get_settings
from app.models.user import User
from app.plugins.client import PluginError, call_plugin
from app.plugins.config import PluginConfig, get_plugins

logger = logging.getLogger(__name__)

# photo: read a photo. outfits: put pieces together. assistant: a request another plugin made
# through POST /api/v1/ai/chat/completions.
AITask = Literal["photo", "outfits", "assistant"]


class AIAnswer(BaseModel):
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    model: str = ""
    plugin: str = ""


@dataclass(frozen=True)
class AIPlugins:
    """The AI plugins that apply to one user, with the settings this user chose for them."""

    user_id: str
    plugins: tuple[tuple[PluginConfig, dict[str, str]], ...]

    @classmethod
    def for_user(cls, user: User) -> "AIPlugins":
        return cls(
            user_id=str(user.id),
            plugins=tuple(
                (p, p.settings_of(user.plugin_settings))
                for p in get_plugins()
                if "ai.complete" in p.hooks
                and p.applies_to(user.id, user.email, user.disabled_plugins)
            ),
        )

    async def complete(
        self, task: AITask, messages: list[dict], max_tokens: int, *, as_json: bool = False
    ) -> AIAnswer | None:
        """The first plugin's answer, or None when the app has to ask its own AI endpoints."""
        for plugin, chosen in self.plugins:
            data = {
                "user_id": self.user_id,
                "task": task,
                "settings": chosen,
                "messages": messages,
                "max_tokens": max_tokens,
                "json": as_json,
            }
            try:
                reply = await call_plugin(
                    plugin, "ai.complete", data, timeout=get_settings().ai_timeout
                )
                answer = AIAnswer.model_validate_json(reply)
            except PluginError as e:
                logger.warning("Plugin %s could not answer (%s): %s", plugin.name, task, e)
            except ValidationError:
                logger.warning("Plugin %s sent an invalid AI answer (%s)", plugin.name, task)
            else:
                logger.info("Plugin %s answered (%s, model: %s)", plugin.name, task, answer.model)
                return answer.model_copy(update={"plugin": plugin.name})
        return None
