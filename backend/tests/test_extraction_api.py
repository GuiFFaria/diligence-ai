from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from diligence_ai.api import main

client = TestClient(main.app)

ROW = {
    "id": 7, "document": "ford-10k", "field": "covenants", "status": "found",
    "review_status": "needs_review", "extracted_at": "2026-12-17T10:00:00+00:00",
    "review_note": None, "items": [], "rejected": 0, "warnings": [],
}


class FakeConn:
    commits = 0

    def commit(self) -> None:
        FakeConn.commits += 1


@pytest.fixture(autouse=True)
def fakes(monkeypatch: pytest.MonkeyPatch) -> None:
    @contextmanager
    def fake_connect():
        yield FakeConn()

    FakeConn.commits = 0
    monkeypatch.setattr(main, "connect", fake_connect)
    monkeypatch.setattr(main.store, "load", lambda conn, doc, rs: [ROW])
    monkeypatch.setattr(main.store, "get", lambda conn, i: ROW if i == 7 else None)
    monkeypatch.setattr(
        main.store,
        "review",
        lambda conn, i, decision, note: (
            {**ROW, "review_status": "accepted", "review_note": note} if i == 7 else None
        ),
    )


def test_list_extractions_passes_filters(monkeypatch: pytest.MonkeyPatch) -> None:
    seen = {}

    def load(conn, doc, rs):
        seen.update(doc=doc, rs=rs)
        return [ROW]

    monkeypatch.setattr(main.store, "load", load)
    res = client.get("/extractions", params={"document": "ford-10k", "review_status": "needs_review"})
    assert res.json() == [ROW] and seen == {"doc": "ford-10k", "rs": "needs_review"}


def test_unknown_review_status_is_rejected() -> None:
    assert client.get("/extractions", params={"review_status": "bogus"}).status_code == 422


def test_get_extraction_and_404() -> None:
    assert client.get("/extractions/7").json()["id"] == 7
    assert client.get("/extractions/8").status_code == 404


def test_review_accepts_and_commits() -> None:
    res = client.post("/extractions/7/review", json={"decision": "accept", "note": "checked"})
    assert res.json()["review_status"] == "accepted" and res.json()["review_note"] == "checked"
    assert FakeConn.commits == 1


def test_review_validation_and_404() -> None:
    assert client.post("/extractions/7/review", json={"decision": "maybe"}).status_code == 422
    assert client.post("/extractions/8/review", json={"decision": "reject"}).status_code == 404


def test_extraction_fields_lists_all_four() -> None:
    names = [f["name"] for f in client.get("/extraction-fields").json()]
    assert names == ["revenue_concentration", "change_of_control", "covenants", "key_risks"]
