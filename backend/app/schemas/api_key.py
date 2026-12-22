"""API key request and response schemas."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

PLUGIN_NAME_MAX_LENGTH = 50

ApiKeyScope = Literal[
    "items:read", "items:write", "images:read", "images:process", "outfits:read", "ai:use"
]


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    scopes: list[ApiKeyScope] = Field(min_length=1)
    plugin: str | None = Field(default=None, max_length=PLUGIN_NAME_MAX_LENGTH)
    expires_at: datetime | None = None

    @field_validator("scopes")
    @classmethod
    def scopes_must_be_unique(cls, value: list[ApiKeyScope]) -> list[ApiKeyScope]:
        if len(value) != len(set(value)):
            raise ValueError("scopes must be unique")
        return value


class ApiKeyUpdateRequest(BaseModel):
    plugin: str | None = Field(max_length=PLUGIN_NAME_MAX_LENGTH)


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
