from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from diligence_ai.db import connect
from diligence_ai.extraction import store
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.qa.answer import Answer, answer_question
from diligence_ai.retrieval.search import search

app = FastAPI(title="diligence-ai")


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


@app.get("/documents")
def documents() -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT d.id, d.name, d.kind, d.ingested_at, count(c.id)"
            " FROM documents d LEFT JOIN chunks c ON c.document_id = d.id"
            " GROUP BY d.id ORDER BY d.name"
        ).fetchall()
    return [
        {"id": r[0], "name": r[1], "kind": r[2], "ingested_at": r[3].isoformat(), "chunks": r[4]}
        for r in rows
    ]


@app.get("/extractions")
def list_extractions(
    document: str | None = None, review_status: ReviewStatus | None = None
) -> list[dict]:
    """Stored extraction results; filter `review_status=needs_review` for the review queue."""
    with connect() as conn:
        return store.load(conn, document, review_status)


@app.get("/extractions/{extraction_id}")
def get_extraction(extraction_id: int) -> dict:
    with connect() as conn:
        found = store.get(conn, extraction_id)
    if found is None:
        raise HTTPException(status_code=404, detail="Extraction not found")
    return found


@app.post("/extractions/{extraction_id}/review")
def review_extraction(extraction_id: int, req: ReviewRequest) -> dict:
    with connect() as conn:
        updated = store.review(conn, extraction_id, req.decision, req.note)
        conn.commit()
    if updated is None:
        raise HTTPException(status_code=404, detail="Extraction not found")
    return updated


@app.get("/extraction-fields")
def extraction_fields() -> list[dict]:
    return [{"name": f.name, "label": f.label} for f in FIELDS.values()]
