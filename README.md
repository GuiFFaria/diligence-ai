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

## Retrieval evals
36 labeled questions over three 10-Ks (Ford, Hertz, Boeing). A chunk is relevant when it comes
from the expected filing, matches every regex in the question's `must_match`, matches none in
the optional `exclude`, and is not a table of contents. The labels are independent of any
retriever. Reproduce with `cd backend && uv run python ../evals/run.py`.

| mode | hit@1 | hit@5 | hit@10 | MRR | ms/query |
|---|---|---|---|---|---|
| vector | 0.47 | 0.75 | 0.81 | 0.599 | 26 |
| keyword | 0.25 | 0.47 | 0.56 | 0.343 | 18 |
| **hybrid (default)** | 0.39 | **0.81** | 0.86 | 0.544 | 33 |
| hybrid + rerank | 0.44 | 0.75 | 0.83 | 0.591 | 1053 |

Findings
- Hybrid finds a relevant passage in the top 5 more often than vector alone (0.81 vs 0.75), but
  vector ranks the first relevant passage higher (hit@1 0.47 vs 0.39, MRR 0.599 vs 0.544).
  Hybrid stays the default because Q&A reads several passages, so recall matters more than
  exact rank. Treat this as a trade-off, not a clear win.
- Keyword search alone is clearly weaker on natural-language questions.
- Cross-encoder reranking (jina-reranker-v1-turbo) recovers rank quality but not recall, at
  about 30x the latency. Not worth it here.
- An earlier version of this table (hit@5 0.89 for hybrid) was inflated: regexes such as `EV`
  matched inside "revenue", glossary definitions and tables of contents counted as answers.
  This version tightens 23 of the 36 labels and excludes contents pages.
- Caveats: with 36 questions, one question moves a metric by about 0.03, so the gaps between
  vector, hybrid and rerank are within noise. Labels are still regex heuristics, and a few
  (for example Ford competition and Hertz pensions) are looser than the rest.

## Status
Done: ingestion (PDF and SEC HTML, chunking, embeddings, pgvector), hybrid retrieval, evals.
Next: cited Q&A, structured extraction, review queue, UI.
