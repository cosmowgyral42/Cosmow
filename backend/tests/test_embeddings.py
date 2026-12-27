import json

import httpx
import pytest

from app.ai.embeddings import EmbeddingError, GeminiEmbeddingProvider
from app.core.config import settings


def make_client(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


@pytest.mark.parametrize(
    ("task_type", "expected_text"),
    [
        (
            "RETRIEVAL_DOCUMENT",
            "title: none | text: hello",
        ),
        (
            "RETRIEVAL_QUERY",
            "task: search result | query: hello",
        ),
    ],
)
def test_embed_sends_correct_gemini_embedding_2_payload(
    monkeypatch, task_type, expected_text
):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "gemini_embedding_model", "gemini-embedding-2")
    monkeypatch.setattr(settings, "gemini_embedding_dimensions", 3)

    def handler(request):
        payload = json.loads(request.content)

        assert request.url.params["key"] == "test-key"
        assert request.url.path.endswith(
            "/models/gemini-embedding-2:embedContent"
        )
        assert payload["content"]["parts"][0]["text"] == expected_text
        assert payload["outputDimensionality"] == 3
        assert "taskType" not in payload

        return httpx.Response(
            200,
            json={"embedding": {"values": [0.1, 0.2, 0.3]}},
        )

    provider = GeminiEmbeddingProvider(make_client(handler))
    try:
        assert provider.embed("hello", task_type=task_type) == [
            0.1, 0.2, 0.3
        ]
    finally:
        provider.close()


def test_missing_key_fails_without_request(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    provider = GeminiEmbeddingProvider(
        make_client(lambda request: pytest.fail("Unexpected HTTP request"))
    )
    try:
        with pytest.raises(EmbeddingError, match="not configured"):
            provider.embed("hello")
    finally:
        provider.close()


@pytest.mark.parametrize(
    ("status_code", "expected_message"),
    [
        (400, "rejected the embedding request"),
        (401, "authentication failed"),
        (402, "billing or account restriction"),
        (403, "access denied"),
        (404, "model was not found"),
        (429, "request limit reached"),
        (500, "temporarily unavailable"),
        (503, "temporarily unavailable"),
    ],
)
def test_provider_http_errors_fail_without_retry(
    monkeypatch, status_code, expected_message
):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(status_code)

    provider = GeminiEmbeddingProvider(make_client(handler))
    try:
        with pytest.raises(EmbeddingError, match=expected_message):
            provider.embed("hello")

        assert len(calls) == 1
    finally:
        provider.close()


def test_empty_text_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    provider = GeminiEmbeddingProvider(
        make_client(lambda request: pytest.fail("Unexpected HTTP request"))
    )
    try:
        with pytest.raises(EmbeddingError, match="empty"):
            provider.embed("  ")
    finally:
        provider.close()


def test_unsupported_task_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    provider = GeminiEmbeddingProvider(
        make_client(lambda request: pytest.fail("Unexpected HTTP request"))
    )
    try:
        with pytest.raises(EmbeddingError, match="Unsupported"):
            provider.embed("hello", task_type="CLASSIFICATION")
    finally:
        provider.close()


@pytest.mark.parametrize(
    "bad_value",
    [float("nan"), float("inf"), float("-inf")],
)
def test_embedding_rejects_non_finite_values(monkeypatch, bad_value):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "gemini_embedding_dimensions", 3)

    provider = GeminiEmbeddingProvider(
        make_client(
            lambda request: httpx.Response(
                200,
                content=json.dumps(
                    {"embedding": {"values": [0.1, bad_value, 0.3]}},
                    allow_nan=True,
                ),
            )
        )
    )

    try:
        with pytest.raises(EmbeddingError, match="invalid vector"):
            provider.embed("hello")
    finally:
        provider.close()
