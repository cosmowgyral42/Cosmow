import json
from collections.abc import Iterator

import httpx

from app.ai.provider import AIProvider
from app.ai.schemas import AIRequest, AIResponse
from app.core.config import FREE_AI_MODELS, settings


class AIProviderError(Exception):
    """Base exception for AI provider failures."""


class AIProviderRateLimitError(AIProviderError):
    """The upstream AI provider rejected a request due to rate limits."""


class OpenRouterProvider(AIProvider):
    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout: float | None = None,
    ):
        if settings.ai_model not in FREE_AI_MODELS:
            raise AIProviderError("Configured AI model is not allowed.")

        self.api_key = settings.openrouter_api_key if api_key is None else api_key
        self.base_url = base_url or settings.openrouter_base_url
        self.timeout = timeout or settings.openrouter_timeout_seconds

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    def _payload(
        self,
        request: AIRequest,
        stream: bool = False,
    ) -> dict:
        return {
            "model": settings.ai_model,
            "messages": (
                ([{
                    "role": "system",
                    "content": request.system_prompt,
                }] if request.system_prompt else [])
                + [{
                    "role": "user",
                    "content": request.prompt,
                }]
            ),
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
            "stream": stream,
        }

    def generate(self, request: AIRequest) -> AIResponse:
        if not self.api_key:
            raise AIProviderError(
                "OpenRouter API key is not configured."
            )

        try:
            response = httpx.post(
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json=self._payload(request),
                timeout=self.timeout,
            )
        except httpx.RequestError as exc:
            raise AIProviderError(
                "Unable to reach the AI provider."
            ) from exc

        if getattr(response, "status_code", None) == 429:
            raise AIProviderRateLimitError(
                "OpenRouter request failed with status 429 (rate limit)."
            )
        if response.is_error:
            raise AIProviderError(
                f"OpenRouter request failed with status {response.status_code}."
            )

        try:
            data = response.json()
            content = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise AIProviderError(
                "OpenRouter returned an invalid response."
            ) from exc

        if not isinstance(content, str) or not content.strip():
            raise AIProviderError(
                "OpenRouter returned an empty response."
            )

        return AIResponse(
            content=content,
            model=data.get("model", settings.ai_model),
            provider="openrouter",
        )

    def stream(self, request: AIRequest) -> Iterator[str]:
        if not self.api_key:
            raise AIProviderError(
                "OpenRouter API key is not configured."
            )

        saw_done = False

        try:
            with httpx.stream(
                "POST",
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json=self._payload(request, stream=True),
                timeout=self.timeout,
            ) as response:

                if getattr(response, "status_code", None) == 429:
                    raise AIProviderRateLimitError(
                        "OpenRouter request failed with status 429 (rate limit)."
                    )

                if response.is_error:
                    raise AIProviderError(
                        f"OpenRouter request failed with status {response.status_code}."
                    )

                for line in response.iter_lines():
                    if not line or not line.startswith("data:"):
                        continue

                    data = line[5:].strip()

                    if data == "[DONE]":
                        saw_done = True
                        break

                    try:
                        chunk = json.loads(data)
                    except json.JSONDecodeError:
                        continue

                    if not isinstance(chunk, dict):
                        continue

                    if chunk.get("error"):
                        raise AIProviderError(
                            "OpenRouter reported a streaming provider error."
                        )

                    choices = chunk.get("choices", [])

                    if not choices or not isinstance(choices, list):
                        continue

                    delta = choices[0].get("delta", {})

                    if not isinstance(delta, dict):
                        continue

                    content = delta.get("content")

                    if isinstance(content, str) and content:
                        yield content

                if not saw_done:
                    raise AIProviderError(
                        "OpenRouter stream ended unexpectedly."
                    )

        except httpx.RequestError as exc:
            raise AIProviderError(
                "Unable to reach the AI provider."
            ) from exc
