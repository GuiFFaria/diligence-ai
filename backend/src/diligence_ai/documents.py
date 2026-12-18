"""SQL for the document lifecycle: processing -> ready | failed."""

from dataclasses import dataclass
from typing import Any

import psycopg

SELECT = (
    "SELECT d.id, d.name, d.kind, d.status, d.error, d.ingested_at, count(c.id)"
    " FROM documents d LEFT JOIN chunks c ON c.document_id = d.id"
)
GROUP = " GROUP BY d.id"
ERROR_LIMIT = 500


def _row(r: tuple) -> dict[str, Any]:
    return {
        "id": r[0], "name": r[1], "kind": r[2], "status": r[3],
        "error": r[4], "ingested_at": r[5], "chunks": r[6],
    }


def list_documents(conn: psycopg.Connection) -> list[dict[str, Any]]:
    return [_row(r) for r in conn.execute(SELECT + GROUP + " ORDER BY d.name").fetchall()]


def get_document(conn: psycopg.Connection, doc_id: int) -> dict[str, Any] | None:
    row = conn.execute(SELECT + " WHERE d.id = %s" + GROUP, (doc_id,)).fetchone()
    return _row(row) if row else None


def conflicts(conn: psycopg.Connection, source_path: str, name: str) -> list[tuple]:
    """Rows that share the stored path (same content) or the display name."""
    return conn.execute(
        "SELECT id, status, source_path, name FROM documents WHERE source_path = %s OR name = %s",
        (source_path, name),
    ).fetchall()


def create_processing(conn: psycopg.Connection, name: str, source_path: str, kind: str) -> int:
    return conn.execute(
        "INSERT INTO documents (name, source_path, kind, status) VALUES (%s, %s, %s, 'processing')"
        " RETURNING id",
        (name, source_path, kind),
    ).fetchone()[0]


def mark_failed(conn: psycopg.Connection, doc_id: int, message: str) -> None:
    conn.execute(
        "UPDATE documents SET status = 'failed', error = %s WHERE id = %s AND status = 'processing'",
        (message[:ERROR_LIMIT], doc_id),
    )


def fail_interrupted(conn: psycopg.Connection) -> int:
    """After a restart nothing is running, so any 'processing' row is an orphan."""
    return conn.execute(
        "UPDATE documents SET status = 'failed', error = %s WHERE status = 'processing'",
        ("Interrupted by a server restart; delete it and upload again",),
    ).rowcount


@dataclass(frozen=True)
class Deleted:
    source_path: str


class NotFound(Exception):
    pass


class StillProcessing(Exception):
    pass


def delete(conn: psycopg.Connection, doc_id: int) -> Deleted:
    """Delete a document; chunks and extractions go with it through ON DELETE CASCADE."""
    row = conn.execute(
        "DELETE FROM documents WHERE id = %s AND status <> 'processing' RETURNING source_path",
        (doc_id,),
    ).fetchone()
    if row:
        return Deleted(row[0])
    if conn.execute("SELECT 1 FROM documents WHERE id = %s", (doc_id,)).fetchone():
        raise StillProcessing
    raise NotFound
