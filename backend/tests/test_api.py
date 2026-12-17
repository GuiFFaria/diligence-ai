from contextlib import contextmanager

import httpx
import pytest
from fastapi.testclient import TestClient

from diligence_ai.api import main
from diligence_ai.qa.conflicts import CONFLICT_SYSTEM
from diligence_ai.qa.guard import SCREEN_SYSTEM
from diligence_ai.retrieval.search import Hit

client = TestClient(main.app)


class FakeProvider:
    reply = "Tariffs raised costs [1]."

    def chat(self, system: str, user: str, **options: object) -> str:
        if system == SCREEN_SYSTEM:
            return "NO"
        if system == CONFLICT_SYSTEM:
            return '{"conflicts": []}'
        return self.reply

    def embed(self, text: str) -> list[float]:
        return [0.0]

    def embed_many(self, texts: list[str]) -> list[list[float]]:
        return [[0.0] for _ in texts]


@pytest.fixture(autouse=True)
def fake_backends(monkeypatch: pytest.MonkeyPatch) -> None:
    @contextmanager
    def fake_connect():
        yield object()

    monkeypatch.setattr(main, "connect", fake_connect)
    monkeypatch.setattr(main, "OllamaProvider", FakeProvider)
    monkeypatch.setattr(
        main,
        "search",
        lambda conn, provider, q, mode, k: [Hit(1, "ford-10k", "Item 7", None, "Tariffs hurt.")],
    )


def test_health() -> None:
    assert client.get("/health").json() == {"status": "ok"}


def test_ask_returns_answer_with_citations() -> None:
    resp = client.post("/ask", json={"question": "What about tariffs?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["found"] is True
    assert body["citations"][0]["document"] == "ford-10k"
    assert set(body) == {"text", "found", "citations", "warnings", "conflicts"}


def test_ask_passes_k_to_retrieval(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[int] = []

    def fake_search(conn, provider, q, mode, k):
        seen.append(k)
        return []

    monkeypatch.setattr(main, "search", fake_search)
    resp = client.post("/ask", json={"question": "What about tariffs?", "k": 3})
    assert seen == [3] and resp.json()["found"] is False


def test_unavailable_llm_returns_502(monkeypatch: pytest.MonkeyPatch) -> None:
    class Down(FakeProvider):
        def chat(self, system: str, user: str, **options: object) -> str:
            raise httpx.ConnectError("refused")

    monkeypatch.setattr(main, "OllamaProvider", Down)
    resp = client.post("/ask", json={"question": "What about tariffs?"})
    assert resp.status_code == 502
    assert resp.json()["detail"] == "LLM backend unavailable"


@pytest.mark.parametrize(
    "payload",
    [{"question": ""}, {"question": "hi"}, {"question": "ok question", "k": 0},
     {"question": "ok question", "k": 99}, {"question": "x" * 1001}, {}],
)
def test_invalid_requests_are_rejected(payload: dict) -> None:
    assert client.post("/ask", json=payload).status_code == 422
