import logging
import sys
from pathlib import Path

import psycopg

from diligence_ai.db import connect, init_schema
from diligence_ai.ingestion.chunk import chunk_sections
from diligence_ai.ingestion.parse import parse_file
from diligence_ai.llm.base import LLMProvider
from diligence_ai.llm.ollama import OllamaProvider

log = logging.getLogger("ingest")
BATCH = 16
SUPPORTED = {".pdf", ".htm", ".html"}


def ingest_file(conn: psycopg.Connection, provider: LLMProvider, path: Path) -> int:
    """Parse, chunk, embed and store one file. Returns chunks written (0 if skipped)."""
    source = str(path.resolve())
    if conn.execute("SELECT 1 FROM documents WHERE source_path = %s", (source,)).fetchone():
        log.info("skip %s (already ingested)", path.name)
        return 0

    chunks = chunk_sections(parse_file(path))
    if not chunks:
        log.warning("no text extracted from %s", path.name)
        return 0

    vectors: list[list[float]] = []
    for i in range(0, len(chunks), BATCH):
        vectors.extend(provider.embed_many([c.text for c in chunks[i : i + BATCH]]))
        log.info("%s: embedded %d/%d", path.name, min(i + BATCH, len(chunks)), len(chunks))

    with conn.transaction():
        doc_id = conn.execute(
            "INSERT INTO documents (name, source_path, kind) VALUES (%s, %s, %s) RETURNING id",
            (path.stem, source, path.suffix.lstrip(".").lower()),
        ).fetchone()[0]
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO chunks (document_id, ordinal, section, page, content, embedding)"
                " VALUES (%s, %s, %s, %s, %s, %s)",
                [
                    (doc_id, c.ordinal, c.section, c.page, c.text, v)
                    for c, v in zip(chunks, vectors, strict=True)
                ],
            )
    return len(chunks)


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
