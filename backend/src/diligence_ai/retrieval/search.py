from dataclasses import dataclass, replace
from typing import Literal

import psycopg
from pgvector import Vector

from diligence_ai.llm.base import LLMProvider

Mode = Literal["vector", "keyword", "hybrid", "hybrid_rerank"]
RRF_K = 60
CANDIDATES = 30  # per retriever, before fusion


@dataclass(frozen=True)
class Hit:
    chunk_id: int
    document: str
    section: str
    page: int | None
    content: str
    score: float = 0.0


_COLUMNS = "c.id, d.name, c.section, c.page, c.content"


def _hit(row: tuple, score: float = 0.0) -> Hit:
    return Hit(row[0], row[1], row[2], row[3], row[4], score)


def vector_search(
    conn: psycopg.Connection,
    query_vec: list[float],
    k: int = CANDIDATES,
    document: str | None = None,
) -> list[Hit]:
    vec = Vector(query_vec)
    if document:
        # Without this, the index returns its nearest candidates first and the filter then
        # removes most of them, leaving fewer than k rows.
        conn.execute("SET LOCAL hnsw.iterative_scan = relaxed_order")
    rows = conn.execute(
        f"SELECT {_COLUMNS} FROM chunks c JOIN documents d ON d.id = c.document_id"
        " WHERE (%s::text IS NULL OR d.name = %s)"
        " ORDER BY c.embedding <=> %s LIMIT %s",
        (document, document, vec, k),
    ).fetchall()
    return [_hit(r) for r in rows]


def keyword_search(
    conn: psycopg.Connection, query: str, k: int = CANDIDATES, document: str | None = None
) -> list[Hit]:
    """Full-text search where ANY query term may match (questions rarely share every word)."""
    rows = conn.execute(
        f"""
        WITH q AS (
            SELECT to_tsquery('english', replace(plainto_tsquery('english', %s)::text, '&', '|'))
                   AS query
        )
        SELECT {_COLUMNS}
        FROM chunks c JOIN documents d ON d.id = c.document_id, q
        WHERE c.tsv @@ q.query AND q.query::text <> ''
          AND (%s::text IS NULL OR d.name = %s)
        ORDER BY ts_rank_cd(c.tsv, q.query) DESC
        LIMIT %s
        """,
        (query, document, document, k),
    ).fetchall()
    return [_hit(r) for r in rows]


def regex_search(
    conn: psycopg.Connection, pattern: str, k: int = 5, document: str | None = None
) -> list[Hit]:
    """Passages matching a regex (case-insensitive), most matches first.

    Catches exact phrasing that an embedding blurs when the phrase is a small part of a
    long passage, for example "35% of our revenues" inside a page of contract risks.
    """
    rows = conn.execute(
        f"SELECT {_COLUMNS} FROM chunks c JOIN documents d ON d.id = c.document_id"
        " WHERE c.content ~* %s AND (%s::text IS NULL OR d.name = %s)"
        " ORDER BY regexp_count(c.content, %s, 1, 'i') DESC, c.ordinal LIMIT %s",
        (pattern, document, document, pattern, k),
    ).fetchall()
    return [_hit(r) for r in rows]


def rrf_fuse(rankings: list[list[Hit]], k: int = RRF_K) -> list[Hit]:
    """Reciprocal rank fusion: robust way to merge rankings with incomparable scores."""
    scores: dict[int, float] = {}
    by_id: dict[int, Hit] = {}
    for ranking in rankings:
        for rank, hit in enumerate(ranking, start=1):
            scores[hit.chunk_id] = scores.get(hit.chunk_id, 0.0) + 1.0 / (k + rank)
            by_id[hit.chunk_id] = hit
    ordered = sorted(scores, key=scores.__getitem__, reverse=True)
    return [replace(by_id[i], score=scores[i]) for i in ordered]


def search(
    conn: psycopg.Connection,
    provider: LLMProvider,
    query: str,
    mode: Mode = "hybrid",
    k: int = 5,
    document: str | None = None,
) -> list[Hit]:
    """Search all documents, or only `document` (by name) when given."""
    if mode == "keyword":
        return keyword_search(conn, query, document=document)[:k]
    vec_hits = vector_search(conn, provider.embed(query), document=document)
    if mode == "vector":
        return vec_hits[:k]
    fused = rrf_fuse([vec_hits, keyword_search(conn, query, document=document)])
    if mode == "hybrid":
        return fused[:k]
    from diligence_ai.retrieval.rerank import rerank  # lazy: loads a model

    return rerank(query, fused[:CANDIDATES], k)
