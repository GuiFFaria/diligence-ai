from typing import Protocol


class LLMProvider(Protocol):
    """Thin interface so models can be swapped (and compared in evals)."""

    def chat(self, system: str, user: str) -> str: ...

    def embed(self, text: str) -> list[float]: ...

    def embed_many(self, texts: list[str]) -> list[list[float]]: ...
