from collections.abc import Iterator
from typing import Protocol


class LLMProvider(Protocol):
    """Thin interface so models can be swapped (and compared in evals)."""

    def chat(
        self,
        system: str,
        user: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        json_output: bool = False,
    ) -> str: ...

    def chat_stream(
        self,
        system: str,
        user: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Iterator[str]:
        """Yield the reply in pieces as it is generated. Closing the iterator aborts generation."""
        ...

    def embed(self, text: str) -> list[float]: ...

    def embed_many(self, texts: list[str]) -> list[list[float]]: ...
