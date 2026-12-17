from diligence_ai.qa.conflicts import CONFLICT_SYSTEM
from diligence_ai.qa.guard import SCREEN_SYSTEM

NO_CONFLICTS = '{"conflicts": []}'


class FakeLLM:
    """Answers screening, conflict-check and answering calls separately."""

    def __init__(
        self,
        reply: str,
        screen_reply: str | list[str] = "NO",
        conflict_reply: str = NO_CONFLICTS
    ) -> None:
        self.reply = reply
        self.screen_reply = screen_reply
        self.conflict_reply = conflict_reply
        self.calls: list[tuple[str, str]] = []
        self.screen_calls: list[str] = []
        self.conflict_calls: list[str] = []

    def chat(
        self,
        system: str,
        user: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        json_output: bool = False,
    ) -> str:
        if system == SCREEN_SYSTEM:
            self.screen_calls.append(user)
            if isinstance(self.screen_reply, list):
                return self.screen_reply[len(self.screen_calls) - 1]
            return self.screen_reply
        if system == CONFLICT_SYSTEM:
            self.conflict_calls.append(user)
            return self.conflict_reply
        self.calls.append((system, user))
        return self.reply

    def embed(self, text: str) -> list[float]:
        return [0.0]

    def embed_many(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]
