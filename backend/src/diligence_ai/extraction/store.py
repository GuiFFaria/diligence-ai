import json
from dataclasses import asdict

import psycopg

from diligence_ai.extraction.extractor import ExtractedItem, FieldResult


def save(conn: psycopg.Connection, result: FieldResult) -> None:
    """Upsert one field result. Re-running replaces the items and resets review state."""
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
        ON CONFLICT (document_id, field) DO UPDATE
          SET status = EXCLUDED.status, payload = EXCLUDED.payload,
              review_status = EXCLUDED.review_status, review_note = NULL, extracted_at = now()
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
        "extracted_at": r[6].isoformat(), "review_note": r[7], **r[4],
    }


_SELECT = """
    SELECT e.id, d.name, e.field, e.status, e.payload, e.review_status, e.extracted_at,
           e.review_note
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
    conn: psycopg.Connection, extraction_id: int, decision: str, note: str | None
) -> dict | None:
    """Record a human decision. Re-running extraction later resets it to the machine's verdict."""
    status = {"accept": "accepted", "reject": "rejected"}[decision]
    conn.execute(
        "UPDATE extractions SET review_status = %s, review_note = %s WHERE id = %s",
        (status, note, extraction_id),
    )
    return get(conn, extraction_id)


def item_from_dict(d: dict) -> ExtractedItem:
    return ExtractedItem(**d)
