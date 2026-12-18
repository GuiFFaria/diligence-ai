import logging
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any, Literal

import httpx
import psycopg
from fastapi import BackgroundTasks, FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator

from diligence_ai import documents as docs
from diligence_ai.api import streaming
from diligence_ai.db import connect, init_schema
from diligence_ai.extraction import store
from diligence_ai.extraction.schemas import FIELDS
from diligence_ai.ingestion import upload
from diligence_ai.ingestion.pipeline import process_document
from diligence_ai.llm.ollama import OllamaProvider
from diligence_ai.qa.answer import Answer, answer_question, stream_answer
from diligence_ai.retrieval.search import search

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Bring an existing database up to the current schema (idempotent).
    try:
        init_schema()
        with connect() as conn:
            if count := docs.fail_interrupted(conn):
                log.warning("marked %d interrupted document(s) as failed", count)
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


def _ask_events(req: AskRequest):
    provider = OllamaProvider()
    try:
        with connect() as conn:
            yield from stream_answer(
                req.question,
                lambda q: search(conn, provider, q, "hybrid", req.k),
                provider,
            )
    finally:
        if close := getattr(provider, "close", None):
            close()


@app.post("/ask/stream")
async def ask_stream(req: AskRequest) -> StreamingResponse:
    """Same pipeline as `/ask`, as Server-Sent Events. See the README for the protocol."""
    events = streaming.event_stream(lambda: _ask_events(req))
    return StreamingResponse(
        streaming.run_in_thread(events),
        media_type="text/event-stream",
        headers=streaming.SSE_HEADERS,
    )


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


DocumentStatus = Literal["processing", "ready", "failed"]


class DocumentOut(BaseModel):
    id: int
    name: str
    kind: str
    status: DocumentStatus
    error: str | None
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
def list_documents() -> list[dict]:
    with connect() as conn:
        return docs.list_documents(conn)


@app.get("/documents/{document_id}", response_model=DocumentOut)
def get_document(document_id: int) -> dict:
    with connect() as conn:
        found = docs.get_document(conn, document_id)
    if found is None:
        raise HTTPException(status_code=404, detail="Document not found")
    return found


@app.post("/documents", response_model=DocumentOut, status_code=202)
def upload_document(
    file: UploadFile, request: Request, background: BackgroundTasks
) -> dict:
    """Validate and store a PDF or HTML file, then ingest it in the background.

    Poll `GET /documents/{id}` until `status` is `ready` or `failed`.
    """
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > upload.max_bytes() + 64 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds the {upload.max_mb()} MB limit")
    try:
        stored = upload.save_upload(file.filename, file.file)
    except upload.UploadError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail) from exc

    final = str(stored.final_path)
    replaced: list[str] = []
    try:
        with connect() as conn:
            clashes = docs.conflicts(conn, final, stored.name)
            for doc_id, status, source, name in clashes:
                if status != "failed":
                    same = source == final
                    raise HTTPException(
                        status_code=409,
                        detail=(
                            f"This file was already uploaded as document {doc_id}"
                            if same
                            else f"A different document named '{name}' exists (id {doc_id}); "
                            "rename the file or delete that document first"
                        ),
                    )
            for doc_id, _, source, _ in clashes:  # a failed attempt is replaced by the retry
                docs.delete(conn, doc_id)
                replaced.append(source)
            doc_id = docs.create_processing(conn, stored.name, final, stored.kind)
            conn.commit()
            try:
                stored.tmp_path.replace(stored.final_path)
            except OSError as exc:
                log.exception("could not store upload for document %d", doc_id)
                docs.mark_failed(conn, doc_id, f"Could not store the file: {exc.strerror}")
                conn.commit()
                raise HTTPException(status_code=500, detail="Could not store the file") from exc
            created = docs.get_document(conn, doc_id)
    except psycopg.errors.UniqueViolation as exc:  # lost a race with an identical upload
        raise HTTPException(status_code=409, detail="This file is already being uploaded") from exc
    finally:
        stored.tmp_path.unlink(missing_ok=True)
    for source in replaced:
        if source != final:
            upload.remove_stored_file(source)
    background.add_task(process_document, doc_id, final)
    return created


@app.delete("/documents/{document_id}", status_code=204)
def delete_document(document_id: int) -> None:
    """Remove a document, its chunks, its extractions and the stored upload."""
    with connect() as conn:
        try:
            deleted = docs.delete(conn, document_id)
        except docs.NotFound as exc:
            raise HTTPException(status_code=404, detail="Document not found") from exc
        except docs.StillProcessing as exc:
            raise HTTPException(
                status_code=409, detail="The document is still being processed; try again shortly"
            ) from exc
        conn.commit()
    upload.remove_stored_file(deleted.source_path)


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
