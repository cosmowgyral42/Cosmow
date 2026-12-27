from app.ai.embeddings import EmbeddingError
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.user import User

def register_and_login(client, email):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "TestPassword123",
            "timezone": "Asia/Kolkata",
        },
    )
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "TestPassword123"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_upload_requires_authentication(client):
    response = client.post(
        "/api/v1/documents/upload",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert response.status_code == 401


def test_upload_txt_succeeds(client, unique_email):
    headers = register_and_login(client, unique_email)
    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("notes.txt", b"Hello COSMOW", "text/plain")},
    )
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "notes"
    assert data["file_size_bytes"] == len(b"Hello COSMOW")

    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.email == unique_email))
        document = db.get(Document, data["id"])
        assert user is not None
        assert document is not None
        assert document.user_id == user.id

        chunk = db.scalar(
            select(DocumentChunk).where(
                DocumentChunk.document_id == document.id
            )
        )
        assert chunk is not None
        assert chunk.content == "Hello COSMOW"
        assert chunk.chunk_index == 0
    finally:
        db.close()


def test_upload_rejects_unsupported_extension(client, unique_email):
    headers = register_and_login(client, unique_email)
    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("payload.exe", b"not allowed", "application/octet-stream")},
    )
    assert response.status_code == 415


def test_upload_rejects_empty_document(client, unique_email):
    headers = register_and_login(client, unique_email)
    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("empty.txt", b"   \n", "text/plain")},
    )
    assert response.status_code == 400


def test_upload_rejects_invalid_utf8(client, unique_email):
    headers = register_and_login(client, unique_email)
    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("invalid.txt", b"\xff\xfe", "text/plain")},
    )
    assert response.status_code == 400


def test_upload_rejects_file_over_one_mb(client, unique_email):
    headers = register_and_login(client, unique_email)
    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("large.txt", b"x" * (1_048_577), "text/plain")},
    )
    assert response.status_code == 413
from sqlalchemy import select

from app.models.document_chunk import DocumentChunk


def test_upload_splits_long_document_into_chunks(client, unique_email):
    headers = register_and_login(client, unique_email)
    text = "a" * 2500

    response = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("long.txt", text.encode("utf-8"), "text/plain")},
    )

    assert response.status_code == 201
    document_id = response.json()["id"]

    db = SessionLocal()
    try:
        chunks = db.scalars(
            select(DocumentChunk)
            .where(DocumentChunk.document_id == document_id)
            .order_by(DocumentChunk.chunk_index)
        ).all()

        assert len(chunks) == 3
        assert [chunk.chunk_index for chunk in chunks] == [0, 1, 2]
        assert all(chunk.char_count <= 1000 for chunk in chunks)
        assert chunks[0].content[-150:] == chunks[1].content[:150]
        assert chunks[1].content[-150:] == chunks[2].content[:150]
    finally:
        db.close()

def test_embedding_api_hides_internal_provider_error(
    client, unique_email, monkeypatch
):
    from app.api.documents import embed_document
    from app.services.document_embedding_service import DocumentEmbeddingError

    headers = register_and_login(client, unique_email)

    upload = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("private.txt", b"Test content", "text/plain")},
    )
    assert upload.status_code == 201
    document_id = upload.json()["id"]

    secret = "GEMINI_API_KEY=super-secret-test-value"

    def fail_embedding(*args, **kwargs):
        raise DocumentEmbeddingError(secret)

    monkeypatch.setattr("app.api.documents.embed_document", fail_embedding)

    response = client.post(
        f"/api/v1/documents/{document_id}/embed",
        headers=headers,
    )

    assert response.status_code == 503
    assert response.json()["detail"] == (
        "Document embedding is temporarily unavailable."
    )
    assert secret not in response.text

def test_list_documents_requires_authentication(client):
    response = client.get("/api/v1/documents/")
    assert response.status_code == 401


def test_list_documents_returns_only_current_users_documents(
    client, unique_email
):
    headers = register_and_login(client, unique_email)
    other_headers = register_and_login(
        client, f"other_{unique_email}"
    )

    client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("mine.txt", b"My document", "text/plain")},
    )
    client.post(
        "/api/v1/documents/upload",
        headers=other_headers,
        files={"file": ("theirs.txt", b"Other document", "text/plain")},
    )

    response = client.get(
        "/api/v1/documents/",
        headers=headers,
    )

    assert response.status_code == 200
    payload = response.json()
    documents = payload["items"]

    assert len(documents) == 1
    assert documents[0]["title"] == "mine"
    assert documents[0]["status"] == "uploaded"
    assert "created_at" in documents[0]
    assert payload["total"] == 1
    assert payload["limit"] == 20
    assert payload["offset"] == 0

def test_document_pagination_and_search(client, unique_email):
    headers = register_and_login(client, unique_email)

    for filename, content in [
        ("alpha.txt", b"Alpha content"),
        ("beta.txt", b"Beta content"),
        ("gamma.txt", b"Gamma content"),
    ]:
        response = client.post(
            "/api/v1/documents/upload",
            headers=headers,
            files={"file": (filename, content, "text/plain")},
        )
        assert response.status_code == 201

    page = client.get(
        "/api/v1/documents/?limit=2&offset=1",
        headers=headers,
    )

    assert page.status_code == 200
    payload = page.json()
    assert payload["total"] == 3
    assert payload["limit"] == 2
    assert payload["offset"] == 1
    assert len(payload["items"]) == 2

    search = client.get(
        "/api/v1/documents/?q=alpha",
        headers=headers,
    )

    assert search.status_code == 200
    assert search.json()["total"] == 1
    assert search.json()["items"][0]["title"] == "alpha"


def test_document_delete_removes_document_and_chunks(
    client, unique_email
):
    headers = register_and_login(client, unique_email)

    upload = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("delete-me.txt", b"Document to delete", "text/plain")},
    )
    assert upload.status_code == 201
    document_id = upload.json()["id"]

    db = SessionLocal()
    try:
        chunk = db.scalar(
            select(DocumentChunk).where(
                DocumentChunk.document_id == document_id
            )
        )
        assert chunk is not None
    finally:
        db.close()

    response = client.delete(
        f"/api/v1/documents/{document_id}",
        headers=headers,
    )
    assert response.status_code == 204

    db = SessionLocal()
    try:
        assert db.get(Document, document_id) is None
        remaining_chunk = db.scalar(
            select(DocumentChunk).where(
                DocumentChunk.document_id == document_id
            )
        )
        assert remaining_chunk is None
    finally:
        db.close()


def test_user_cannot_delete_another_users_document(
    client, unique_email
):
    owner_headers = register_and_login(client, unique_email)
    attacker_headers = register_and_login(
        client, f"attacker_{unique_email}"
    )

    upload = client.post(
        "/api/v1/documents/upload",
        headers=owner_headers,
        files={"file": ("private.txt", b"Private document", "text/plain")},
    )
    assert upload.status_code == 201
    document_id = upload.json()["id"]

    response = client.delete(
        f"/api/v1/documents/{document_id}",
        headers=attacker_headers,
    )

    assert response.status_code == 404

    db = SessionLocal()
    try:
        assert db.get(Document, document_id) is not None
    finally:
        db.close()


def test_delete_document_requires_authentication(client):
    response = client.delete("/api/v1/documents/1")

    assert response.status_code == 401


def test_delete_nonexistent_document_returns_404(
    client, unique_email
):
    headers = register_and_login(client, unique_email)

    db = SessionLocal()
    try:
        highest_id = db.scalar(
            select(Document.id)
            .order_by(Document.id.desc())
            .limit(1)
        ) or 0
        nonexistent_id = highest_id + 1
    finally:
        db.close()

    response = client.delete(
        f"/api/v1/documents/{nonexistent_id}",
        headers=headers,
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Document not found."


def test_unauthorized_delete_preserves_document_and_chunks(
    client, unique_email
):
    owner_headers = register_and_login(client, unique_email)
    attacker_headers = register_and_login(
        client, f"attacker_chunks_{unique_email}"
    )

    upload = client.post(
        "/api/v1/documents/upload",
        headers=owner_headers,
        files={"file": ("protected.txt", b"Protected content", "text/plain")},
    )

    assert upload.status_code == 201
    document_id = upload.json()["id"]

    db = SessionLocal()
    try:
        original_chunk = db.scalar(
            select(DocumentChunk).where(
                DocumentChunk.document_id == document_id
            )
        )
        assert original_chunk is not None
    finally:
        db.close()

    response = client.delete(
        f"/api/v1/documents/{document_id}",
        headers=attacker_headers,
    )

    assert response.status_code == 404

    db = SessionLocal()
    try:
        assert db.get(Document, document_id) is not None

        remaining_chunk = db.scalar(
            select(DocumentChunk).where(
                DocumentChunk.document_id == document_id
            )
        )
        assert remaining_chunk is not None
        assert remaining_chunk.content == "Protected content"
    finally:
        db.close()


def test_fetch_document_chunks_returns_ordered_chunks(client, unique_email):
    headers = register_and_login(client, unique_email)
    content = "a" * 2500

    upload = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("ordered.txt", content.encode(), "text/plain")},
    )

    assert upload.status_code == 201
    document_id = upload.json()["id"]

    response = client.get(
        f"/api/v1/documents/{document_id}/chunks",
        headers=headers,
    )

    assert response.status_code == 200
    payload = response.json()

    assert payload["document_id"] == document_id
    assert payload["total"] == 3
    assert [chunk["chunk_index"] for chunk in payload["chunks"]] == [0, 1, 2]
    assert [chunk["char_count"] for chunk in payload["chunks"]] == [1000, 1000, 800]
    assert payload["chunks"][0]["content"] == content[:1000]
    assert payload["chunks"][1]["content"] == content[850:1850]
    assert payload["chunks"][2]["content"] == content[1700:]


def test_fetch_document_chunks_requires_authentication(client):
    response = client.get("/api/v1/documents/1/chunks")

    assert response.status_code == 401


def test_user_cannot_fetch_another_users_chunks(client, unique_email):
    owner_headers = register_and_login(client, unique_email)
    attacker_headers = register_and_login(
        client, f"chunk_attacker_{unique_email}"
    )

    upload = client.post(
        "/api/v1/documents/upload",
        headers=owner_headers,
        files={"file": ("private.txt", b"Private chunks", "text/plain")},
    )

    assert upload.status_code == 201
    document_id = upload.json()["id"]

    response = client.get(
        f"/api/v1/documents/{document_id}/chunks",
        headers=attacker_headers,
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Document not found."


def test_fetch_nonexistent_document_chunks_returns_404(client, unique_email):
    headers = register_and_login(client, unique_email)

    db = SessionLocal()
    try:
        highest_id = db.scalar(
            select(Document.id).order_by(Document.id.desc()).limit(1)
        ) or 0
        nonexistent_id = highest_id + 1
    finally:
        db.close()

    response = client.get(
        f"/api/v1/documents/{nonexistent_id}/chunks",
        headers=headers,
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Document not found."


def test_fetch_document_with_no_chunks_returns_empty_list(client, unique_email):
    headers = register_and_login(client, unique_email)

    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.email == unique_email))
        assert user is not None

        document = Document(
            user_id=user.id,
            title="Empty document",
            original_filename="empty.txt",
            content_type="text/plain",
            file_size_bytes=0,
            status="uploaded",
        )
        db.add(document)
        db.commit()
        db.refresh(document)
        document_id = document.id
    finally:
        db.close()

    response = client.get(
        f"/api/v1/documents/{document_id}/chunks",
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json() == {
        "document_id": document_id,
        "total": 0,
        "chunks": [],
    }


def test_embedding_api_returns_429_for_quota_failure(
    client, unique_email, monkeypatch
):
    headers = register_and_login(client, unique_email)

    upload = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("quota.txt", b"Test content", "text/plain")},
    )
    assert upload.status_code == 201

    document_id = upload.json()["id"]

    def fail_embedding(*args, **kwargs):
        raise EmbeddingError(
            "Private provider error containing sensitive details",
            status_code=429,
        )

    monkeypatch.setattr("app.api.documents.embed_document", fail_embedding)

    response = client.post(
        f"/api/v1/documents/{document_id}/embed",
        headers=headers,
    )

    assert response.status_code == 429
    assert response.json()["detail"] == (
        "Gemini request limit reached. Please wait before trying again."
    )
    assert "Private provider error" not in response.text
