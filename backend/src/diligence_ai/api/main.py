import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from diligence_ai.db import connect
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
