from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.conversation import Conversation
from app.models.message import Message


def create_conversation(
    db: Session,
    user_id: int,
    title: str = "New conversation",
) -> Conversation:
    conversation = Conversation(
        user_id=user_id,
        title=title[:255],
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    return conversation


def get_conversation_by_id(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> Conversation | None:
    statement = select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.user_id == user_id,
    )
    return db.scalar(statement)


def get_user_conversations(
    db: Session,
    user_id: int,
) -> list[Conversation]:
    statement = (
        select(Conversation)
        .where(Conversation.user_id == user_id)
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
    )
    return list(db.scalars(statement).all())


def get_conversation_messages(
    db: Session,
    conversation_id: int,
    user_id: int,
) -> list[Message]:
    conversation = get_conversation_by_id(
        db,
        conversation_id,
        user_id,
    )

    if conversation is None:
        return []

    statement = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
    )
    return list(db.scalars(statement).all())


def create_message(
    db: Session,
    conversation_id: int,
    user_id: int,
    role: str,
    content: str,
    sources: list[dict[str, Any]] | None = None,
) -> Message | None:
    if role not in {"user", "assistant"}:
        raise ValueError("Invalid message role.")

    conversation = get_conversation_by_id(
        db,
        conversation_id,
        user_id,
    )

    if conversation is None:
        return None

    message = Message(
        conversation_id=conversation_id,
        role=role,
        content=content,
        sources=sources or [],
    )

    conversation.updated_at = datetime.now(timezone.utc)

    if role == "user" and conversation.title == "New conversation":
        conversation.title = content.strip()[:255] or "New conversation"

    db.add(message)
    db.commit()
    db.refresh(message)

    return message
