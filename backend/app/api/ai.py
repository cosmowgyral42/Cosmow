from typing import Annotated
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.ai.providers.openrouter import OpenRouterProvider
from app.ai.schemas import AIRequest, AIResponse
from app.api.auth_dependencies import get_current_user
from app.api.dependencies import get_db
from app.models.user import User
from app.core.config import settings
from app.services.ai_quota import get_current_usage, get_user_today
from app.services.ai_service import (
    AIService,
    AIServiceError,
    AIServiceQuotaError,
    AIServiceRateLimitError,
)

router = APIRouter(prefix="/ai", tags=["AI"])

ai_service = AIService(
    provider=OpenRouterProvider(),
)


def _handle_ai_error(exc: AIServiceError) -> HTTPException:
    if isinstance(exc, AIServiceQuotaError):
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Daily AI request limit reached.",
        )

    if isinstance(exc, AIServiceRateLimitError):
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="AI provider rate limit reached. Please retry later.",
        )

    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="AI service is temporarily unavailable.",
    )


@router.post(
    "/generate",
    response_model=AIResponse,
)
def generate_ai_response(
    request: AIRequest,
    http_request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    request_id = http_request.state.request_id

    try:
        return ai_service.generate(
            db=db,
            user=current_user,
            request=request,
            request_id=request_id,
        )
    except AIServiceError as exc:
        raise _handle_ai_error(exc) from None


@router.post("/stream")
def stream_ai_response(
    request: AIRequest,
    http_request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    request_id = http_request.state.request_id

    try:
        generator = ai_service.stream(
            db=db,
            user=current_user,
            request=request,
            request_id=request_id,
        )

        return StreamingResponse(
            generator,
            media_type="text/plain",
            headers={"X-Request-ID": request_id},
        )

    except AIServiceError as exc:
        raise _handle_ai_error(exc) from None

@router.get("/usage")
def get_ai_usage(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    today = get_user_today(current_user)
    usage = get_current_usage(db, current_user, today)

    used = usage.request_count if usage else 0
    reserved = usage.reserved_count if usage else 0
    limit = settings.daily_ai_request_limit

    return {
        "usage_date": today.isoformat(),
        "daily_limit": limit,
        "used": used,
        "reserved": reserved,
        "remaining": max(0, limit - used - reserved),
        "reset_date": (today + timedelta(days=1)).isoformat(),
    }
