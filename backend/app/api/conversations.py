from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.auth_dependencies import get_current_user
from app.api.dependencies import get_db
from app.models.user import User
from app.repositories.conversation import (
    create_conversation,
    create_message,
    get_conversation_by_id,
    get_conversation_messages,
    get_user_conversations,
)

router = APIRouter(prefix="/conversations", tags=["Conversations"])


class ConversationCreate(BaseModel):
    title: str = Field(default="New conversation", min_length=1, max_length=255)


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationListResponse(BaseModel):
    items: list[ConversationResponse]
    total: int


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    sources: list[dict[str, Any]]
    created_at: datetime


class MessageListResponse(BaseModel):
    conversation_id: int
    items: list[MessageResponse]
    total: int


@router.post(
    "",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_new_conversation(
    request: ConversationCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    return create_conversation(
        db,
        user_id=current_user.id,
        title=request.title.strip(),
    )


@router.get("", response_model=ConversationListResponse)
def list_conversations(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    items = get_user_conversations(db, current_user.id)

    return ConversationListResponse(
        items=items,
        total=len(items),
    )


@router.get(
    "/{conversation_id}/messages",
    response_model=MessageListResponse,
)
def list_conversation_messages(
    conversation_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    conversation = get_conversation_by_id(
        db,
        conversation_id,
        current_user.id,
    )

    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    items = get_conversation_messages(
        db,
        conversation_id,
        current_user.id,
    )

    return MessageListResponse(
        conversation_id=conversation_id,
        items=items,
        total=len(items),
    )


@router.delete(
    "/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_conversation(
    conversation_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    conversation = get_conversation_by_id(
        db,
        conversation_id,
        current_user.id,
    )

    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    db.delete(conversation)
    db.commit()

    return Response(status_code=status.HTTP_204_NO_CONTENT)
