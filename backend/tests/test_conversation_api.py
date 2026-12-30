from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.api.auth_dependencies import get_current_user
from app.api.dependencies import get_db
from app.api import conversations as conversation_api
from app.main import app


def setup_function():
    app.dependency_overrides[get_current_user] = (
        lambda: SimpleNamespace(id=42)
    )
    app.dependency_overrides[get_db] = lambda: object()


def teardown_function():
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_db, None)


def test_create_conversation(monkeypatch):
    expected = SimpleNamespace(
        id=1,
        title="Interview preparation",
        created_at="2026-12-30T10:00:00Z",
        updated_at="2026-12-30T10:00:00Z",
    )

    def fake_create(db, *, user_id, title):
        assert user_id == 42
        assert title == "Interview preparation"
        return expected

    monkeypatch.setattr(
        conversation_api, "create_conversation", fake_create
    )

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/conversations",
            json={"title": "Interview preparation"},
        )

    assert response.status_code == 201
    assert response.json()["title"] == "Interview preparation"


def test_list_conversations(monkeypatch):
    expected = [
        SimpleNamespace(
            id=1,
            title="First chat",
            created_at="2026-12-30T10:00:00Z",
            updated_at="2026-12-30T10:00:00Z",
        )
    ]

    def fake_list(db, user_id):
        assert user_id == 42
        return expected

    monkeypatch.setattr(
        conversation_api, "get_user_conversations", fake_list
    )

    with TestClient(app) as client:
        response = client.get("/api/v1/conversations")

    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["title"] == "First chat"


def test_get_conversation_messages(monkeypatch):
    conversation = SimpleNamespace(id=7)
    messages = [
        SimpleNamespace(
            id=1,
            role="user",
            content="Explain RAG",
            sources=[],
            created_at="2026-12-30T10:00:00Z",
        ),
        SimpleNamespace(
            id=2,
            role="assistant",
            content="RAG retrieves relevant context.",
            sources=[{"title": "Notes"}],
            created_at="2026-12-30T10:01:00Z",
        ),
    ]

    monkeypatch.setattr(
        conversation_api,
        "get_conversation_by_id",
        lambda db, conversation_id, user_id: conversation,
    )
    monkeypatch.setattr(
        conversation_api,
        "get_conversation_messages",
        lambda db, conversation_id, user_id: messages,
    )

    with TestClient(app) as client:
        response = client.get("/api/v1/conversations/7/messages")

    assert response.status_code == 200
    assert response.json()["total"] == 2
    assert response.json()["items"][1]["sources"][0]["title"] == "Notes"


def test_messages_return_404_for_unowned_conversation(monkeypatch):
    monkeypatch.setattr(
        conversation_api,
        "get_conversation_by_id",
        lambda db, conversation_id, user_id: None,
    )

    with TestClient(app) as client:
        response = client.get("/api/v1/conversations/999/messages")

    assert response.status_code == 404


def test_delete_conversation(monkeypatch):
    conversation = SimpleNamespace(id=7)
    deleted = {}

    class FakeDB:
        def delete(self, item):
            deleted["id"] = item.id

        def commit(self):
            deleted["committed"] = True

    app.dependency_overrides[get_db] = lambda: FakeDB()

    monkeypatch.setattr(
        conversation_api,
        "get_conversation_by_id",
        lambda db, conversation_id, user_id: conversation,
    )

    with TestClient(app) as client:
        response = client.delete("/api/v1/conversations/7")

    assert response.status_code == 204
    assert deleted == {"id": 7, "committed": True}


def test_delete_unowned_conversation_returns_404(monkeypatch):
    monkeypatch.setattr(
        conversation_api,
        "get_conversation_by_id",
        lambda db, conversation_id, user_id: None,
    )

    with TestClient(app) as client:
        response = client.delete("/api/v1/conversations/999")

    assert response.status_code == 404
