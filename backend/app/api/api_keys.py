"""User API key management endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.database import DbSession
from app.models.user import User
from app.plugins.config import get_plugins
from app.schemas.api_key import (
    ApiKeyCreatedResponse,
    ApiKeyCreateRequest,
    ApiKeyResponse,
    ApiKeyUpdateRequest,
)
from app.services.api_key_service import ApiKeyService
from app.utils.auth import get_current_user
from app.utils.errors import CodedHTTPException

router = APIRouter(prefix="/auth/api-keys", tags=["Authentication"])


def _check_plugin(name: str | None, user: User) -> None:
    if name is not None and not any(
        p.name == name and p.available_to(user.id, user.email) for p in get_plugins()
    ):
        raise CodedHTTPException(status.HTTP_404_NOT_FOUND, "PLUGIN_NOT_FOUND", "Plugin not found")


@router.post("", response_model=ApiKeyCreatedResponse, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    request: ApiKeyCreateRequest,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> ApiKeyCreatedResponse:
    _check_plugin(request.plugin, current_user)
    api_key, token = await ApiKeyService(db).create(current_user.id, request)
    metadata = ApiKeyResponse.model_validate(api_key)
    return ApiKeyCreatedResponse(**metadata.model_dump(), token=token)


@router.get("", response_model=list[ApiKeyResponse])
async def list_api_keys(
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[ApiKeyResponse]:
    keys = await ApiKeyService(db).list_for_user(current_user.id)
    return [ApiKeyResponse.model_validate(key) for key in keys]


@router.patch("/{key_id}", response_model=ApiKeyResponse)
async def update_api_key(
    key_id: UUID,
    request: ApiKeyUpdateRequest,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> ApiKeyResponse:
    _check_plugin(request.plugin, current_user)
    api_key = await ApiKeyService(db).set_plugin(current_user.id, key_id, request.plugin)
    if api_key is None:
        raise CodedHTTPException(
            status.HTTP_404_NOT_FOUND, "API_KEY_NOT_FOUND", "API key not found"
        )
    return ApiKeyResponse.model_validate(api_key)


@router.post("/{key_id}/revoke", response_model=ApiKeyResponse)
async def revoke_api_key(
    key_id: UUID,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> ApiKeyResponse:
    api_key = await ApiKeyService(db).revoke(current_user.id, key_id)
    if api_key is None:
        raise CodedHTTPException(
            status.HTTP_404_NOT_FOUND, "API_KEY_NOT_FOUND", "API key not found"
        )
    return ApiKeyResponse.model_validate(api_key)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_api_key(
    key_id: UUID,
    db: DbSession,
    current_user: Annotated[User, Depends(get_current_user)],
) -> Response:
    result = await ApiKeyService(db).delete(current_user.id, key_id)
    if result == "not_found":
        raise CodedHTTPException(
            status.HTTP_404_NOT_FOUND, "API_KEY_NOT_FOUND", "API key not found"
        )
    if result == "active":
        raise CodedHTTPException(
            status.HTTP_409_CONFLICT, "API_KEY_ACTIVE", "Revoke API key before deleting it"
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
