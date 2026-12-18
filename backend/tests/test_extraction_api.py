from contextlib import contextmanager
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from diligence_ai.api import main

client = TestClient(main.app)
WHEN = datetime(2026, 12, 17, 10, 0, tzinfo=UTC)

ROW = {
    "id": 7, "document": "ford-10k", "field": "covenants", "status": "found",
    "review_status": "needs_review", "extracted_at": WHEN, "review_note": None,
    "review_history": [], "rejected": 0, "warnings": [],
    "items": [{
        "data": {"summary": "Liquidity floor", "kind": "liquidity"},
        "quote": "maintain a minimum of $4 billion", "document": "ford-10k",
        "section": "Item 7", "page": None, "confidence": "high", "flags": [],
    }],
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

    def review(conn, i, decision, note, seen):
        if i != 7:
            raise main.store.NotFound
        if seen != WHEN:
            raise main.store.Stale
        if decision == "accept" and note == "failed-run":
            raise main.store.NotReviewable
        return {**ROW, "review_status": "accepted", "review_note": note}

    FakeConn.commits = 0
    monkeypatch.setattr(main, "connect", fake_connect)
    monkeypatch.setattr(main.store, "load", lambda conn, doc, rs: [ROW])
    monkeypatch.setattr(main.store, "get", lambda conn, i: ROW if i == 7 else None)
    monkeypatch.setattr(main.store, "review", review)


def body(**over: object) -> dict:
    return {"decision": "accept", "note": "checked", "extracted_at": WHEN.isoformat(), **over}


def test_list_extractions_passes_filters(monkeypatch: pytest.MonkeyPatch) -> None:
    seen = {}

    def load(conn, doc, rs):
        seen.update(doc=doc, rs=rs)
        return [ROW]

    monkeypatch.setattr(main.store, "load", load)
    res = client.get("/extractions", params={"document": "ford-10k", "review_status": "needs_review"})
    assert res.status_code == 200 and res.json()[0]["id"] == 7
    assert seen == {"doc": "ford-10k", "rs": "needs_review"}
    assert res.json()[0]["items"][0]["confidence"] == "high"


def test_unknown_review_status_is_rejected() -> None:
    assert client.get("/extractions", params={"review_status": "bogus"}).status_code == 422


def test_get_extraction_and_404() -> None:
    assert client.get("/extractions/7").json()["id"] == 7
    assert client.get("/extractions/8").status_code == 404


def test_review_accepts_and_commits() -> None:
    res = client.post("/extractions/7/review", json=body())
    assert res.json()["review_status"] == "accepted" and res.json()["review_note"] == "checked"
    assert FakeConn.commits == 1


def test_review_validation_and_404() -> None:
    assert client.post("/extractions/7/review", json=body(decision="maybe")).status_code == 422
    no_version = {"decision": "accept"}
    assert client.post("/extractions/7/review", json=no_version).status_code == 422
    assert client.post("/extractions/8/review", json=body(decision="reject")).status_code == 404


def test_review_of_a_changed_result_is_409_and_not_committed() -> None:
    stale = body(extracted_at=datetime(2026, 12, 18, tzinfo=UTC).isoformat())
    res = client.post("/extractions/7/review", json=stale)
    assert res.status_code == 409 and "reload" in res.json()["detail"]
    assert FakeConn.commits == 0


def test_blank_note_becomes_none() -> None:
    res = client.post("/extractions/7/review", json=body(note="   "))
    assert res.json()["review_note"] is None


def test_extraction_fields_lists_all_four() -> None:
    names = [f["name"] for f in client.get("/extraction-fields").json()]
    assert names == ["revenue_concentration", "change_of_control", "covenants", "key_risks"]


def test_accepting_a_failed_run_is_409() -> None:
    res = client.post("/extractions/7/review", json=body(note="failed-run"))
    assert res.status_code == 409 and "failed" in res.json()["detail"]
    assert FakeConn.commits == 0
