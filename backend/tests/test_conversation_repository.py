import uuid

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import engine
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.user import User
from app.repositories.conversation import (
    create_conversation,
    create_message,
    get_conversation_by_id,
    get_conversation_messages,
    get_user_conversations,
)


@pytest.fixture
def db_session():
    connection = engine.connect()
    transaction = connection.begin()
    db = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
    )

    try:
        yield db
    finally:
        db.close()
        transaction.rollback()
        connection.close()


def create_test_user(db: Session) -> User:
    user = User(
        email=f"conversation_{uuid.uuid4().hex}@example.com",
        password_hash="test-password-hash",
        timezone="UTC",
    )
    db.add(user)
    db.flush()
    return user


def test_create_and_list_conversations(db_session):
    user = create_test_user(db_session)

    conversation = create_conversation(
        db_session,
        user_id=user.id,
        title="Test conversation",
    )

    assert conversation.id is not None
    assert conversation.user_id == user.id
    assert conversation.title == "Test conversation"

    conversations = get_user_conversations(db_session, user.id)

    assert len(conversations) == 1
    assert conversations[0].id == conversation.id


def test_create_and_retrieve_messages(db_session):
    user = create_test_user(db_session)
    conversation = create_conversation(db_session, user.id)

    user_message = create_message(
        db_session,
        conversation.id,
        user.id,
        "user",
        "Explain RAG.",
    )

    sources = [{
        "reference": "S1",
        "document_id": 10,
        "chunk_id": 20,
        "title": "RAG Notes",
    }]

    assistant_message = create_message(
        db_session,
        conversation.id,
        user.id,
        "assistant",
        "RAG retrieves relevant context.",
        sources,
    )

    assert user_message is not None
    assert assistant_message is not None
    assert assistant_message.sources == sources

    messages = get_conversation_messages(
        db_session,
        conversation.id,
        user.id,
    )

    assert [message.role for message in messages] == [
        "user",
        "assistant",
    ]
    assert messages[1].sources == sources


def test_user_cannot_access_another_users_conversation(db_session):
    owner = create_test_user(db_session)
    another_user = create_test_user(db_session)

    conversation = create_conversation(db_session, owner.id)

    assert get_conversation_by_id(
        db_session,
        conversation.id,
        another_user.id,
    ) is None

    assert get_conversation_messages(
        db_session,
        conversation.id,
        another_user.id,
    ) == []

    assert create_message(
        db_session,
        conversation.id,
        another_user.id,
        "user",
        "Unauthorized message",
    ) is None


def test_deleting_conversation_cascades_to_messages(db_session):
    user = create_test_user(db_session)
    conversation = create_conversation(db_session, user.id)

    create_message(
        db_session,
        conversation.id,
        user.id,
        "user",
        "Test message",
    )

    db_session.delete(conversation)
    db_session.commit()

    remaining = db_session.scalar(
        select(func.count())
        .select_from(Message)
        .where(Message.conversation_id == conversation.id)
    )

    assert remaining == 0


def test_invalid_message_role_is_rejected(db_session):
    user = create_test_user(db_session)
    conversation = create_conversation(db_session, user.id)

    with pytest.raises(ValueError, match="Invalid message role"):
        create_message(
            db_session,
            conversation.id,
            user.id,
            "system",
            "Invalid role",
        )
