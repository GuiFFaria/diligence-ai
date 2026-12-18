import json
from dataclasses import asdict
from datetime import datetime

import psycopg

from diligence_ai.extraction.extractor import ExtractedItem, FieldResult


class NotFound(Exception):
    pass


class Stale(Exception):
    """The result changed after the reviewer loaded it."""


class NotReviewable(Exception):
    pass


def save(conn: psycopg.Connection, result: FieldResult) -> None:
    """Upsert one field result.

    A human decision survives a re-run that produces identical output. If the output changed,
    the decision no longer applies: the result goes back to the machine's verdict and the old
    decision is appended to `review_history` instead of being lost.
    """
    needs_review = result.status == "failed" or any(i.confidence == "low" for i in result.items)
    payload = {
        "items": [asdict(i) for i in result.items],
        "rejected": result.rejected,
        "warnings": result.warnings,
    }
    conn.execute(
        """
        INSERT INTO extractions (document_id, field, status, payload, review_status)
        SELECT id, %s, %s, %s::jsonb, %s FROM documents WHERE name = %s
        ON CONFLICT (document_id, field) DO UPDATE SET
          review_history = CASE
            WHEN extractions.review_status IN ('accepted', 'rejected')
                 AND extractions.payload <> EXCLUDED.payload
            THEN extractions.review_history || jsonb_build_array(jsonb_build_object(
                   'review_status', extractions.review_status,
                   'review_note', extractions.review_note,
                   'extracted_at', extractions.extracted_at,
                   'superseded_at', clock_timestamp()))
            ELSE extractions.review_history END,
          review_status = CASE
            WHEN extractions.review_status IN ('accepted', 'rejected')
                 AND extractions.payload = EXCLUDED.payload
            THEN extractions.review_status ELSE EXCLUDED.review_status END,
          review_note = CASE
            WHEN extractions.review_status IN ('accepted', 'rejected')
                 AND extractions.payload = EXCLUDED.payload
            THEN extractions.review_note ELSE NULL END,
          extracted_at = CASE
            WHEN extractions.payload = EXCLUDED.payload
            THEN extractions.extracted_at ELSE clock_timestamp() END,
          status = EXCLUDED.status,
          payload = EXCLUDED.payload
        """,
        (
            result.field,
            result.status,
            json.dumps(payload),
            "needs_review" if needs_review else "auto_accepted",
            result.document,
        ),
    )


def _row(r: tuple) -> dict:
    return {
        "id": r[0], "document": r[1], "field": r[2], "status": r[3], "review_status": r[5],
        "extracted_at": r[6], "review_note": r[7], "review_history": r[8], **r[4],
    }


_SELECT = """
    SELECT e.id, d.name, e.field, e.status, e.payload, e.review_status, e.extracted_at,
           e.review_note, e.review_history
    FROM extractions e JOIN documents d ON d.id = e.document_id
"""


def load(
    conn: psycopg.Connection, document: str | None = None, review_status: str | None = None
) -> list[dict]:
    rows = conn.execute(
        _SELECT + " WHERE (%s::text IS NULL OR d.name = %s)"
        " AND (%s::text IS NULL OR e.review_status = %s) ORDER BY d.name, e.field",
        (document, document, review_status, review_status),
    ).fetchall()
    return [_row(r) for r in rows]


def get(conn: psycopg.Connection, extraction_id: int) -> dict | None:
    r = conn.execute(_SELECT + " WHERE e.id = %s", (extraction_id,)).fetchone()
    return _row(r) if r else None


def review(
    conn: psycopg.Connection,
    extraction_id: int,
    decision: str,
    note: str | None,
    seen_extracted_at: datetime,
) -> dict:
    """Record a human decision on the version the reviewer saw (identified by extracted_at).

    Raises NotFound, Stale (re-extracted since it was loaded) or NotReviewable (accepting a
    failed run).
    """
    current = get(conn, extraction_id)
    if current is None:
        raise NotFound
    if decision == "accept" and current["status"] == "failed":
        raise NotReviewable
    status = {"accept": "accepted", "reject": "rejected"}[decision]
    updated = conn.execute(
        "UPDATE extractions SET review_status = %s, review_note = %s"
        " WHERE id = %s AND extracted_at = %s",
        (status, note, extraction_id, seen_extracted_at),
    )
    if updated.rowcount == 0:
        raise Stale
    return get(conn, extraction_id)  # type: ignore[return-value]


def item_from_dict(d: dict) -> ExtractedItem:
    return ExtractedItem(**d)
