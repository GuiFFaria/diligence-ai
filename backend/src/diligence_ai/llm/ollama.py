import json
from collections.abc import Iterator

import httpx

from diligence_ai.config import settings


class OllamaProvider:
    def __init__(self, base_url: str | None = None) -> None:
        self._client = httpx.Client(base_url=base_url or settings.ollama_base_url, timeout=settings.ollama_timeout_s)

    def chat(
        self,
        system: str,
        user: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        json_output: bool = False,
    ) -> str:
        options: dict[str, float | int] = {"num_ctx": settings.ollama_num_ctx}
        if temperature is not None:
            options["temperature"] = temperature
        if max_tokens is not None:
            options["num_predict"] = max_tokens
        resp = self._client.post(
            "/api/chat",
            json={
                "model": settings.ollama_chat_model,
                "stream": False,
                "options": options,
                **({"format": "json"} if json_output else {}),
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
            },
        )
        resp.raise_for_status()
        return resp.json()["message"]["content"]

    def chat_stream(
        self,
        system: str,
        user: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Iterator[str]:
        options: dict[str, float | int] = {"num_ctx": settings.ollama_num_ctx}
        if temperature is not None:
            options["temperature"] = temperature
        if max_tokens is not None:
            options["num_predict"] = max_tokens
        payload = {
            "model": settings.ollama_chat_model,
            "stream": True,
            "options": options,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        # Leaving the `with` (including when the consumer closes this generator early) closes
        # the HTTP connection, which makes Ollama stop generating.
        with self._client.stream("POST", "/api/chat", json=payload) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if not line:
                    continue
                chunk = json.loads(line)
                if "error" in chunk:  # Ollama reports mid-stream failures in-band
                    raise httpx.HTTPError(f"Ollama error: {chunk['error']}")
                if text := chunk.get("message", {}).get("content"):
                    yield text
                if chunk.get("done"):
                    return

    def close(self) -> None:
        self._client.close()

    def embed_many(self, texts: list[str]) -> list[list[float]]:
        resp = self._client.post(
            "/api/embed",
            json={"model": settings.ollama_embed_model, "input": texts},
        )
        resp.raise_for_status()
        return resp.json()["embeddings"]

    def embed(self, text: str) -> list[float]:
        resp = self._client.post(
            "/api/embeddings",
            json={"model": settings.ollama_embed_model, "prompt": text},
        )
        resp.raise_for_status()
        return resp.json()["embedding"]
