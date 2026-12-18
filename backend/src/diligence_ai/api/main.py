import logging
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, field_validator

from diligence_ai.db import connect, init_schema
from diligence_ai.extraction import store
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.qa.answer import Answer, answer_question
from diligence_ai.retrieval.search import search

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Bring an existing database up to the current schema (idempotent).
    try:
        init_schema()
    except Exception:
        log.exception("Could not initialise the schema; database endpoints will fail")
    yield


app = FastAPI(title="diligence-ai", lifespan=lifespan)


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    k: int = Field(default=6, ge=1, le=12, description="Number of passages given to the model")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ask", response_model=Answer)
def ask(req: AskRequest) -> Answer:
    provider = OllamaProvider()
    try:
        with connect() as conn:
            return answer_question(
                req.question,
                lambda q: search(conn, provider, q, "hybrid", req.k),
                provider,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="LLM backend unavailable") from exc


ReviewStatus = Literal["needs_review", "auto_accepted", "accepted", "rejected"]


class ReviewRequest(BaseModel):
    decision: Literal["accept", "reject"]
    note: str | None = Field(default=None, max_length=1000)
    extracted_at: datetime = Field(
        description="The `extracted_at` of the result the reviewer saw; a mismatch returns 409"
    )

    @field_validator("note")
    @classmethod
    def blank_note_is_none(cls, v: str | None) -> str | None:
        return (v or "").strip() or None


class DocumentOut(BaseModel):
    id: int
    name: str
    kind: str
    ingested_at: datetime
    chunks: int


class ExtractedItemOut(BaseModel):
    data: dict[str, Any]
    quote: str
    document: str
    section: str
    page: int | None
    confidence: Literal["high", "low"]
    flags: list[str]


class ExtractionOut(BaseModel):
    id: int
    document: str
    field: str
    status: Literal["found", "not_found", "failed"]
    review_status: ReviewStatus
    review_note: str | None
    review_history: list[dict[str, Any]]
    extracted_at: datetime
    items: list[ExtractedItemOut]
    rejected: int
    warnings: list[str]


class FieldOut(BaseModel):
    name: str
    label: str


@app.get("/documents", response_model=list[DocumentOut])
def documents() -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT d.id, d.name, d.kind, d.ingested_at, count(c.id)"
            " FROM documents d LEFT JOIN chunks c ON c.document_id = d.id"
            " GROUP BY d.id ORDER BY d.name"
        ).fetchall()
    return [
        {"id": r[0], "name": r[1], "kind": r[2], "ingested_at": r[3], "chunks": r[4]}
        for r in rows
    ]


@app.get("/extractions", response_model=list[ExtractionOut])
def list_extractions(
    document: str | None = None, review_status: ReviewStatus | None = None
) -> list[dict]:
    """Stored extraction results; filter `review_status=needs_review` for the review queue."""
    with connect() as conn:
        return store.load(conn, document, review_status)


@app.get("/extractions/{extraction_id}", response_model=ExtractionOut)
def get_extraction(extraction_id: int) -> dict:
    with connect() as conn:
        found = store.get(conn, extraction_id)
    if found is None:
        raise HTTPException(status_code=404, detail="Extraction not found")
    return found


@app.post("/extractions/{extraction_id}/review", response_model=ExtractionOut)
def review_extraction(extraction_id: int, req: ReviewRequest) -> dict:
    with connect() as conn:
        try:
            updated = store.review(
                conn, extraction_id, req.decision, req.note, req.extracted_at
            )
        except store.NotFound as exc:
            raise HTTPException(status_code=404, detail="Extraction not found") from exc
        except store.Stale as exc:
            raise HTTPException(
                status_code=409, detail="Result changed since you loaded it; reload and review again"
            ) from exc
        except store.NotReviewable as exc:
            raise HTTPException(
                status_code=409, detail="A failed extraction cannot be accepted; re-run it"
            ) from exc
        conn.commit()
    return updated


@app.get("/extraction-fields", response_model=list[FieldOut])
def extraction_fields() -> list[dict]:
    return [{"name": f.name, "label": f.label} for f in FIELDS.values()]
