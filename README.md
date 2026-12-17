# diligence-ai

AI analyst for private-equity due diligence. Upload a data room (contracts, filings,
presentations), ask questions and get answers with page-level citations, and extract
key terms into validated, reviewable tables.

Runs fully local and free: Ollama models, Postgres + pgvector, no paid APIs.

## Stack
- **Backend:** Python 3.12, FastAPI, Pydantic, Postgres + pgvector
- **LLM:** Ollama (default), optional Gemini free tier, behind a provider interface
- **Frontend:** Next.js, TypeScript, Tailwind, shadcn/ui, beUI (planned)

## Layout
```
backend/    FastAPI app, ingestion, retrieval, extraction, evals
frontend/   Next.js UI (planned)
data/       sample data room (downloaded, not committed)
client/     executive summary, demo script, rollout plan
```

## Quick start (backend)
```bash
docker compose up -d db
cd backend && uv sync
uv run uvicorn diligence_ai.api.main:app --reload
uv run pytest
```

## Status
Scaffold only. See the roadmap in this README as features land.
