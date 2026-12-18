"""Runs the real SQL against Postgres inside a transaction that is always rolled back.

Skipped when no database is reachable (for example in an environment without Docker).
"""

from datetime import UTC, datetime

import psycopg
import pytest

from diligence_ai.db import connect, init_schema
from diligence_ai.extraction import store
from diligence_ai.extraction.extractor import ExtractedItem, FieldResult

DOC = "pytest-doc"


def item(quote: str, confidence: str = "high") -> ExtractedItem:
    return ExtractedItem(
        data={"summary": "A covenant", "kind": "financial"}, quote=quote, document=DOC,
        section="Item 7", page=3, confidence=confidence, flags=[],  # type: ignore[arg-type]
    )


def result(*items: ExtractedItem, status: str = "found") -> FieldResult:
    return FieldResult("covenants", DOC, status, list(items))  # type: ignore[arg-type]


@pytest.fixture
def conn():
    try:
        init_schema()
        c = connect()
    except psycopg.OperationalError:
        pytest.skip("Postgres not reachable")
    c.execute(
        "INSERT INTO documents (name, source_path, kind) VALUES (%s, %s, 'htm')",
        (DOC, "/tmp/pytest-doc.htm"),
    )
    yield c
    c.rollback()
    c.close()


def only(conn) -> dict:
    (row,) = store.load(conn, DOC)
    return row


def test_save_and_load_round_trip(conn) -> None:
    store.save(conn, result(item("maintain a minimum of $4 billion")))
    row = only(conn)
    assert row["field"] == "covenants" and row["review_status"] == "auto_accepted"
    assert row["items"][0]["quote"] == "maintain a minimum of $4 billion"
    assert row["review_history"] == []


def test_low_confidence_goes_to_the_queue_and_filter_works(conn) -> None:
    store.save(conn, result(item("some short quote here", "low")))
    assert [r["document"] for r in store.load(conn, DOC, "needs_review")] == [DOC]
    assert store.load(conn, DOC, "accepted") == []


def test_review_records_decision_and_requires_the_version_seen(conn) -> None:
    store.save(conn, result(item("q one one one one", "low")))
    row = only(conn)
    done = store.review(conn, row["id"], "accept", "ok", row["extracted_at"])
    assert done["review_status"] == "accepted" and done["review_note"] == "ok"
    with pytest.raises(store.Stale):
        store.review(conn, row["id"], "reject", None, datetime(2000, 1, 1, tzinfo=UTC))
    with pytest.raises(store.NotFound):
        store.review(conn, 10**9, "accept", None, row["extracted_at"])


def test_failed_run_cannot_be_accepted(conn) -> None:
    store.save(conn, result(status="failed"))
    row = only(conn)
    assert row["review_status"] == "needs_review"
    with pytest.raises(store.NotReviewable):
        store.review(conn, row["id"], "accept", None, row["extracted_at"])
    assert store.review(conn, row["id"], "reject", None, row["extracted_at"])["review_status"] == (
        "rejected"
    )


def test_identical_rerun_keeps_the_human_decision(conn) -> None:
    store.save(conn, result(item("q one one one one", "low")))
    row = only(conn)
    store.review(conn, row["id"], "accept", "fine", row["extracted_at"])
    store.save(conn, result(item("q one one one one", "low")))
    again = only(conn)
    assert again["review_status"] == "accepted" and again["review_note"] == "fine"
    assert again["extracted_at"] == row["extracted_at"] and again["review_history"] == []


def test_changed_rerun_resets_but_archives_the_old_decision(conn) -> None:
    store.save(conn, result(item("q one one one one", "low")))
    row = only(conn)
    store.review(conn, row["id"], "reject", "wrong number", row["extracted_at"])
    store.save(conn, result(item("a different quote entirely", "low")))
    after = only(conn)
    assert after["review_status"] == "needs_review" and after["review_note"] is None
    assert after["extracted_at"] > row["extracted_at"]
    (old,) = after["review_history"]
    assert old["review_status"] == "rejected" and old["review_note"] == "wrong number"
    with pytest.raises(store.Stale):  # a reviewer holding the old version is turned away
        store.review(conn, row["id"], "accept", None, row["extracted_at"])
