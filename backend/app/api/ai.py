"""The app's AI for plugins, so that they need neither an AI key nor a model of their own."""

import logging
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from app.models.user import User
from app.plugins.ai import AIPlugins
from app.services.ai_service import AIDisabledError, AIService, require_internal_ai
from app.utils.auth import get_current_user
from app.utils.errors import CodedHTTPException
from app.utils.rate_limit import rate_limit_by_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["AI"])

MAX_TEXT_LENGTH = 50_000
MAX_IMAGE_LENGTH = 8 * 1024 * 1024
MAX_IMAGES = 5

Text = Annotated[str, Field(max_length=MAX_TEXT_LENGTH)]


class ImageUrl(BaseModel):
    # Only pictures sent along: an address would have the AI provider fetch it.
    url: str = Field(
        pattern=r"^data:image/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$",
        max_length=MAX_IMAGE_LENGTH,
    )


class TextPart(BaseModel):
    type: Literal["text"]
    text: Text


class ImagePart(BaseModel):
    type: Literal["image_url"]
    image_url: ImageUrl


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: Text | list[Annotated[TextPart | ImagePart, Field(discriminator="type")]]


class ResponseFormat(BaseModel):
    type: Literal["text", "json_object"]


class ChatRequest(BaseModel):
    """The part of an OpenAI chat request that is used. Anything else is ignored, the model
    too: which AI answers is the choice of the account the key belongs to."""

    messages: list[ChatMessage] = Field(min_length=1, max_length=20)
    response_format: ResponseFormat | None = None
    stream: Literal[False] = False


class ChatChoice(BaseModel):
    index: int = 0
    message: ChatMessage
    finish_reason: str = "stop"


class ChatResponse(BaseModel):
    id: str
    object: str = "chat.completion"
    model: str = "wardrowbe"
    choices: list[ChatChoice]


@router.post("/chat/completions", response_model=ChatResponse)
async def chat_completions(
    request: ChatRequest, current_user: Annotated[User, Depends(get_current_user)]
) -> ChatResponse:
    parts = [p for m in request.messages if isinstance(m.content, list) for p in m.content]
    images = sum(isinstance(p, ImagePart) for p in parts)
    if images > MAX_IMAGES:
        raise CodedHTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "AI_TOO_MANY_IMAGES",
            f"At most {MAX_IMAGES} images per request",
            {"max": MAX_IMAGES},
        )
    try:
        require_internal_ai("vision" if images else "text")
    except AIDisabledError as e:
        raise CodedHTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "AI_DISABLED", "The internal AI is disabled"
        ) from e
    await rate_limit_by_user(current_user.id, "plugin-ai", max_requests=60, window_seconds=60)

    try:
        content = await AIService(plugins=AIPlugins.for_user(current_user)).answer_plugin(
            [m.model_dump() for m in request.messages],
            has_images=images > 0,
            as_json=request.response_format is not None
            and request.response_format.type == "json_object",
        )
    except Exception as e:
        logger.error(f"AI request of a plugin failed: {e}")
        raise CodedHTTPException(
            status.HTTP_502_BAD_GATEWAY, "AI_UNREACHABLE", "The AI service could not be reached"
        ) from e
    return ChatResponse(
        id=f"chatcmpl-{uuid4().hex}",
        choices=[ChatChoice(message=ChatMessage(role="assistant", content=content))],
    )
