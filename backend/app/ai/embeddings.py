import math

import httpx

from app.core.config import settings


class EmbeddingError(Exception):
    """Safe, user-facing embedding failure."""

    def __init__(self, message: str, *, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


class GeminiEmbeddingProvider:
    """Hosted Gemini embeddings; never switches to a paid or local provider."""

    API_URL = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "{model}:embedContent"
    )

    def __init__(self, client: httpx.Client | None = None):
        self.client = client or httpx.Client(
            timeout=settings.gemini_embedding_timeout_seconds
        )
        self._owns_client = client is None

    def embed(
        self,
        text: str,
        *,
        task_type: str = "RETRIEVAL_DOCUMENT",
    ) -> list[float]:
        if not settings.gemini_api_key:
            raise EmbeddingError("Embeddings are not configured.")

        if not text or not text.strip():
            raise EmbeddingError("Cannot embed empty text.")

        if task_type == "RETRIEVAL_DOCUMENT":
            formatted_text = f"title: none | text: {text}"
        elif task_type == "RETRIEVAL_QUERY":
            formatted_text = f"task: search result | query: {text}"
        else:
            raise EmbeddingError("Unsupported embedding task.")

        url = self.API_URL.format(model=settings.gemini_embedding_model)
        payload = {
            "model": f"models/{settings.gemini_embedding_model}",
            "content": {"parts": [{"text": formatted_text}]},
            "outputDimensionality": settings.gemini_embedding_dimensions,
        }

        try:
            response = self.client.post(
                url,
                params={"key": settings.gemini_api_key},
                json=payload,
            )

            status = response.status_code

            if status == 400:
                raise EmbeddingError(
                    "Gemini rejected the embedding request. Check its configuration."
                )
            if status == 401:
                raise EmbeddingError(
                    "Gemini authentication failed. Check the API key."
                )
            if status == 402:
                raise EmbeddingError(
                    "Gemini rejected the request due to a billing or account restriction."
                )
            if status == 403:
                raise EmbeddingError(
                    "Gemini access denied. Check API and model permissions."
                )
            if status == 404:
                raise EmbeddingError(
                    "The configured Gemini embedding model was not found."
                )
            if status == 429:
                raise EmbeddingError(
                    "Gemini request limit reached. No automatic retry was attempted.",
                    status_code=429,
                )
            if status >= 500:
                raise EmbeddingError(
                    "Gemini is temporarily unavailable. No automatic retry was attempted."
                )
            if status >= 400:
                raise EmbeddingError(
                    "Gemini rejected the embedding request. No retry was attempted."
                )

            response.raise_for_status()
            data = response.json()
            values = data["embedding"]["values"]

            if (
                not isinstance(values, list)
                or len(values) != settings.gemini_embedding_dimensions
                or not all(
                    isinstance(value, (int, float)) and math.isfinite(value)
                    for value in values
                )
            ):
                raise EmbeddingError(
                    "Embedding provider returned an invalid vector."
                )

            return [float(value) for value in values]

        except EmbeddingError:
            raise
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            raise EmbeddingError(
                "Embedding service is unavailable. No fallback was attempted."
            ) from exc

    def close(self) -> None:
        if self._owns_client:
            self.client.close()
