import logging
import sys
from pathlib import Path

import psycopg

from diligence_ai import documents
from diligence_ai.db import connect, init_schema
from diligence_ai.ingestion.chunk import chunk_sections
from diligence_ai.ingestion.models import Chunk
from diligence_ai.ingestion.parse import parse_file
from diligence_ai.llm.base import LLMProvider
from diligence_ai.llm.ollama import OllamaProvider

log = logging.getLogger("ingest")
BATCH = 16
SUPPORTED = {".pdf", ".htm", ".html"}


def _embed(provider: LLMProvider, name: str, chunks: list[Chunk]) -> list[list[float]]:
    vectors: list[list[float]] = []
    for i in range(0, len(chunks), BATCH):
        vectors.extend(provider.embed_many([c.embed_text for c in chunks[i : i + BATCH]]))
        log.info("%s: embedded %d/%d", name, min(i + BATCH, len(chunks)), len(chunks))
    return vectors


def _insert_chunks(
    conn: psycopg.Connection, doc_id: int, chunks: list[Chunk], vectors: list[list[float]]
) -> None:
    with conn.cursor() as cur:
        cur.executemany(
            "INSERT INTO chunks (document_id, ordinal, section, page, content, embedding)"
            " VALUES (%s, %s, %s, %s, %s, %s)",
            [
                (doc_id, c.ordinal, c.section, c.page, c.text, v)
                for c, v in zip(chunks, vectors, strict=True)
            ],
        )


def ingest_file(conn: psycopg.Connection, provider: LLMProvider, path: Path) -> int:
    """Parse, chunk, embed and store one file. Returns chunks written (0 if skipped)."""
    source = str(path.resolve())
    if conn.execute("SELECT 1 FROM documents WHERE source_path = %s", (source,)).fetchone():
        log.info("skip %s (already ingested)", path.name)
        return 0

    chunks = chunk_sections(parse_file(path), title=path.stem.replace("-", " "))
    if not chunks:
        log.warning("no text extracted from %s", path.name)
        return 0

    vectors = _embed(provider, path.name, chunks)
    with conn.transaction():
        doc_id = conn.execute(
            "INSERT INTO documents (name, source_path, kind) VALUES (%s, %s, %s) RETURNING id",
            (path.stem, source, path.suffix.lstrip(".").lower()),
        ).fetchone()[0]
        _insert_chunks(conn, doc_id, chunks, vectors)
    return len(chunks)


class NoTextError(Exception):
    pass


def ingest_document(
    conn: psycopg.Connection, provider: LLMProvider, doc_id: int, path: Path
) -> int:
    """Fill in a document row created by the upload API, then mark it ready.

    Chunks and the status change commit together, so a document is never `ready`
    without its chunks, and a failure leaves no partial chunks behind.
    """
    # The display name (not the hashed upload file name) tells the embedding which document this is.
    row = conn.execute("SELECT name FROM documents WHERE id = %s", (doc_id,)).fetchone()
    chunks = chunk_sections(parse_file(path), title=(row[0] if row else path.stem).replace("-", " "))
    if not chunks:
        raise NoTextError("No extractable text found (a scanned PDF needs OCR, which is not supported)")
    vectors = _embed(provider, path.name, chunks)
    with conn.transaction():
        _insert_chunks(conn, doc_id, chunks, vectors)
        done = conn.execute(
            "UPDATE documents SET status = 'ready', error = NULL, ingested_at = now()"
            " WHERE id = %s AND status = 'processing'",
            (doc_id,),
        )
        if done.rowcount != 1:
            raise RuntimeError("Document disappeared during ingestion")  # rolls the chunks back
    return len(chunks)


def run_ingestion(
    conn: psycopg.Connection, provider: LLMProvider, doc_id: int, path: Path
) -> None:
    """Ingest one uploaded document; any failure is recorded on the row, never raised."""
    try:
        ingest_document(conn, provider, doc_id, path)
    except Exception as exc:
        log.exception("ingestion of document %d failed", doc_id)
        message = str(exc) if isinstance(exc, NoTextError) else f"{type(exc).__name__}: {exc}"
        documents.mark_failed(conn, doc_id, message)


def process_document(doc_id: int, path: str) -> None:
    """Background entry point: own connection, own provider, commit at the end."""
    try:
        with connect() as conn:
            run_ingestion(conn, OllamaProvider(), doc_id, Path(path))
    except Exception:
        # Could not even reach the database to record the failure; startup recovery catches it.
        log.exception("could not record the outcome of document %d", doc_id)


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = argv if argv is not None else sys.argv[1:]
    root = Path(args[0] if args else "../data/raw")
    files = sorted(p for p in root.rglob("*") if p.suffix.lower() in SUPPORTED)
    if not files:
        raise SystemExit(f"No supported files found under {root.resolve()}")

    init_schema()
    provider = OllamaProvider()
    with connect() as conn:
        total = sum(ingest_file(conn, provider, f) for f in files)
    log.info("done: %d chunks written from %d files", total, len(files))


if __name__ == "__main__":
    main()
