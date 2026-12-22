"""API key request and response schemas."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

PLUGIN_NAME_MAX_LENGTH = 50

ApiKeyScope = Literal[
    "items:read", "items:write", "images:read", "images:process", "outfits:read", "ai:use"
]


def _unique_scopes(value: list[ApiKeyScope]) -> list[ApiKeyScope]:
    if len(value) != len(set(value)):
        raise ValueError("scopes must be unique")
    return value


ApiKeyScopes = Annotated[list[ApiKeyScope], Field(min_length=1), AfterValidator(_unique_scopes)]


class PluginKeyRequest(BaseModel):
    scopes: ApiKeyScopes
    expires_at: datetime | None = None


class ApiKeyCreateRequest(PluginKeyRequest):
    name: str = Field(min_length=1, max_length=100)
    plugin: str | None = Field(default=None, max_length=PLUGIN_NAME_MAX_LENGTH)


class ApiKeyUpdateRequest(BaseModel):
    """Only the fields that are sent change."""

    model_config = ConfigDict(extra="forbid")

    plugin: str | None = Field(default=None, max_length=PLUGIN_NAME_MAX_LENGTH)
    # A default instead of None, because a key without any permission is refused.
    scopes: ApiKeyScopes = []


class ApiKeyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    scopes: list[str]
    plugin: str | None
    expires_at: datetime | None
    revoked_at: datetime | None
    last_used_at: datetime | None
    created_at: datetime


class ApiKeyCreatedResponse(ApiKeyResponse):
    token: str
