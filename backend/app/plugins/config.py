import base64
import binascii
import logging
from collections.abc import Iterable, Mapping
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)

from app.config import get_settings
from app.schemas.api_key import ApiKeyScope
from app.utils.garment_vocabulary import TYPES

logger = logging.getLogger(__name__)

SECRET_PREFIX = "whsec_"
MIN_SECRET_BYTES = 24

HookName = Literal["outfit.prepare", "outfit.check", "ai.complete"]
EventName = Literal["item.created", "item.analyzed", "outfit.created", "outfit.accepted"]


def signing_key(secret: str) -> bytes:
    return base64.b64decode(secret.removeprefix(SECRET_PREFIX), validate=True)


class SettingOption(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    value: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=60)
    # Shown next to the title once chosen; the description shows in the open list.
    hint: str | None = Field(default=None, min_length=1, max_length=30)
    description: str | None = Field(default=None, min_length=1, max_length=120)


class PluginSetting(BaseModel):
    """A choice each account makes for itself in the settings."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    key: str = Field(pattern=r"^[a-z][a-z0-9_]{0,49}$")
    title: str = Field(min_length=1, max_length=60)
    description: str | None = Field(default=None, min_length=1, max_length=200)
    options: Annotated[tuple[SettingOption, ...], Field(min_length=2, max_length=20)]
    default: str

    @model_validator(mode="after")
    def _known_default(self) -> "PluginSetting":
        values = [option.value for option in self.options]
        if len(values) != len(set(values)):
            raise ValueError("every option of a setting needs its own value")
        if self.default not in values:
            raise ValueError("default must be the value of one of the options")
        return self

    def accepts(self, value: object) -> bool:
        return any(option.value == value for option in self.options)


class QuickFilter(BaseModel):
    """A button above the wardrobe that shows only the matching items."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    key: str = Field(pattern=r"^[a-z][a-z0-9_]{0,49}$")
    title: str = Field(min_length=1, max_length=30)
    # An item matches when all the conditions that are given apply.
    types: tuple[str, ...] = ()
    name_contains: str | None = Field(default=None, min_length=1, max_length=50)
    name_excludes: str | None = Field(default=None, min_length=1, max_length=50)

    @model_validator(mode="after")
    def _usable(self) -> "QuickFilter":
        if unknown := sorted(set(self.types) - set(TYPES)):
            raise ValueError(f"unknown item types: {', '.join(unknown)}")
        if not (self.types or self.name_contains or self.name_excludes):
            raise ValueError("a quick filter needs types, name_contains or name_excludes")
        return self


class SuggestedScope(BaseModel):
    """A permission the plugin's API key needs. The person sees it preset and can change it."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    scope: ApiKeyScope
    # What people read when they leave the permission out.
    without: str | None = Field(default=None, min_length=1, max_length=120)


class PluginConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)

    name: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,49}$")
    # What people read in their settings instead of the name.
    title: str | None = Field(default=None, min_length=1, max_length=60)
    description: str | None = Field(default=None, min_length=1, max_length=200)
    # Left out together by a plugin that has no service, because the app does all it asks for.
    url: str | None = None
    secret: SecretStr | None = None
    hooks: frozenset[HookName] = frozenset()
    events: frozenset[EventName] = frozenset()
    quick_filters: Annotated[tuple[QuickFilter, ...], Field(max_length=10)] = ()
    # Empty for a plugin that needs no API key, None when the operator did not say.
    key_scopes: tuple[SuggestedScope, ...] | None = None
    settings_title: str | None = Field(default=None, min_length=1, max_length=60)
    settings: Annotated[tuple[PluginSetting, ...], Field(max_length=20)] = ()
    # What people read while the plugin is switched off or does not answer.
    off_note: str | None = Field(default=None, min_length=1, max_length=200)
    failure_note: str | None = Field(default=None, min_length=1, max_length=200)
    # Account ids or email addresses; None applies the plugin to every account.
    users: Annotated[frozenset[str], Field(min_length=1)] | None = None

    @field_validator("url")
    @classmethod
    def _plain_http_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        parts = urlsplit(value)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise ValueError("url must be an http or https address")
        if parts.username or parts.password:
            raise ValueError("url must not contain a user name or password")
        return value

    @field_validator("secret")
    @classmethod
    def _strong_secret(cls, value: SecretStr | None) -> SecretStr | None:
        if value is None:
            return None
        secret = value.get_secret_value()
        try:
            usable = (
                secret.startswith(SECRET_PREFIX) and len(signing_key(secret)) >= MIN_SECRET_BYTES
            )
        except (binascii.Error, ValueError):
            usable = False
        if not usable:
            raise ValueError(
                f"secret must be {SECRET_PREFIX} followed by at least {MIN_SECRET_BYTES} "
                "base64-encoded bytes"
            )
        return value

    @field_validator("settings")
    @classmethod
    def _unique_keys(cls, value: tuple[PluginSetting, ...]) -> tuple[PluginSetting, ...]:
        keys = [setting.key for setting in value]
        if len(keys) != len(set(keys)):
            raise ValueError("every setting needs its own key")
        return value

    @field_validator("quick_filters")
    @classmethod
    def _unique_filters(cls, value: tuple[QuickFilter, ...]) -> tuple[QuickFilter, ...]:
        keys = [quick_filter.key for quick_filter in value]
        if len(keys) != len(set(keys)):
            raise ValueError("every quick filter needs its own key")
        return value

    @field_validator("key_scopes")
    @classmethod
    def _unique_scopes(
        cls, value: tuple[SuggestedScope, ...] | None
    ) -> tuple[SuggestedScope, ...] | None:
        scopes = [suggested.scope for suggested in value or ()]
        if len(scopes) != len(set(scopes)):
            raise ValueError("every scope can be listed only once")
        return value

    @field_validator("users")
    @classmethod
    def _lowercase_users(cls, value: frozenset[str] | None) -> frozenset[str] | None:
        return None if value is None else frozenset(user.strip().lower() for user in value)

    @model_validator(mode="after")
    def _reachable(self) -> "PluginConfig":
        if (self.url is None) != (self.secret is None):
            raise ValueError("url and secret belong together")
        if self.url is None:
            if self.hooks or self.events or self.key_scopes or self.settings:
                raise ValueError("hooks, events, key_scopes and settings need a url and a secret")
            if not self.quick_filters:
                raise ValueError("a plugin without a url needs quick_filters")
        return self

    @property
    def has_service(self) -> bool:
        return self.url is not None

    def applies_to(self, user_id: object, email: str | None, disabled: Iterable[str]) -> bool:
        return self.name not in disabled and self.available_to(user_id, email)

    def settings_of(self, chosen: Mapping[str, Mapping[str, str]]) -> dict[str, str]:
        """An account's choices, with the default for what it never chose or is gone by now."""
        mine = chosen.get(self.name, {})
        return {
            s.key: mine[s.key] if s.accepts(mine.get(s.key)) else s.default for s in self.settings
        }

    def available_to(self, user_id: object, email: str | None) -> bool:
        if self.users is None:
            return True
        return str(user_id).lower() in self.users or (email or "").lower() in self.users


class PluginsFile(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    plugins: list[PluginConfig] = []

    @field_validator("plugins")
    @classmethod
    def _unique_names(cls, value: list[PluginConfig]) -> list[PluginConfig]:
        names = [plugin.name for plugin in value]
        if len(names) != len(set(names)):
            raise ValueError("every plugin needs its own name")
        return value


# A broken file stops the app at startup rather than silently dropping the operator's rules.
@lru_cache
def get_plugins() -> tuple[PluginConfig, ...]:
    path = get_settings().plugins_file
    if not path:
        return ()
    try:
        parsed = PluginsFile.model_validate_json(Path(path).read_bytes())
    except OSError as e:
        raise RuntimeError(f"PLUGINS_FILE could not be read: {e}") from None
    except ValidationError as e:
        raise RuntimeError(f"PLUGINS_FILE is invalid: {e}") from None
    logger.info("Plugins: %s", ", ".join(p.name for p in parsed.plugins) or "none")
    return tuple(parsed.plugins)
