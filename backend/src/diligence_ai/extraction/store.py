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
              review_status = EXCLUDED.review_status, extracted_at = now()
        """,
        (
            result.field,
            result.status,
            json.dumps(payload),
            "needs_review" if needs_review else "auto_accepted",
            result.document,
        ),
    )


def load(conn: psycopg.Connection, document: str | None = None) -> list[dict]:
    rows = conn.execute(
        """
        SELECT d.name, e.field, e.status, e.payload, e.review_status, e.extracted_at
        FROM extractions e JOIN documents d ON d.id = e.document_id
        WHERE (%s::text IS NULL OR d.name = %s)
        ORDER BY d.name, e.field
        """,
        (document, document),
    ).fetchall()
    return [
        {
            "document": r[0], "field": r[1], "status": r[2], "review_status": r[4],
            "extracted_at": r[5].isoformat(), **r[3],
        }
        for r in rows
    ]


def item_from_dict(d: dict) -> ExtractedItem:
    return ExtractedItem(**d)
