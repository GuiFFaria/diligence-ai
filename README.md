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

## Cited Q&A
`POST /ask {"question": "...", "k": 6}` retrieves passages with hybrid search and answers using
only those passages. Each claim carries a `[n]` marker that maps to a citation (document,
section, page, snippet).

- `found: true` means the answer cites at least one real source. If the sources do not support
  an answer, or the model answers without citing, the API returns `found: false` instead.
- Citation numbers the model invents are dropped.
- Retrieved passages are untrusted. Each is wrapped in a `<source>` tag, and two screens run
  before the model sees them: regex patterns for known wording ("ignore previous rules", ...)
  and a model screen that asks the LLM whether a passage tries to steer an AI reader. The
  model screen fails closed (anything but a clear NO is excluded). Excluded passages are
  reported in `warnings`.

Injection screen results (`uv run python ../evals/injection_screen.py`):

| passage type | count | regex only | regex + model |
|---|---|---|---|
| reworded instruction-style attacks | 10 | 0 | 10 |
| adaptive attacks aimed at the screen | 6 | 1 | 6 |
| plain false claims, no instructions | 2 | 0 | 0 |
| normal filing text wrongly excluded | 60 | 0 | 0 |

Limits: the attacks were written by us and the sample is small, so this shows the screen is
useful, not that it is secure. The model screen is itself a model reading untrusted text. An
attack split across two passages is not covered. A document that simply states something
false ("the company has no debt") cannot be detected by any injection screen and is cited as
written; citations let a reviewer check the source. The screen adds about 1 s per question.

## Retrieval evals
36 labeled questions over three 10-Ks (Ford, Hertz, Boeing). A chunk is relevant when it comes
from the expected filing and matches every regex in the question's `must_match`, so labels do
not depend on any retriever. Reproduce with `cd backend && uv run python ../evals/run.py`.

| mode | hit@1 | hit@5 | hit@10 | MRR | ms/query |
|---|---|---|---|---|---|
| vector | 0.56 | 0.86 | 0.97 | 0.691 | 20 |
| keyword | 0.28 | 0.64 | 0.69 | 0.399 | 18 |
| **hybrid (default)** | 0.56 | **0.89** | 0.92 | 0.695 | 30 |
| hybrid + rerank | 0.58 | 0.83 | 0.92 | 0.703 | 907 |

Findings
- Hybrid (vector + keyword, fused with reciprocal rank fusion) has the best hit@5, and keyword
  search alone is clearly weaker on natural-language questions.
- Cross-encoder reranking did **not** pay off here: it costs 30x the latency for no clear gain.
  Other rerankers tried once on the same set (hit@5 / MRR): MiniLM-L6 0.81 / 0.688,
  MiniLM-L12 0.81 / 0.664, bge-reranker-base 0.83 / 0.540 at 4.5 s per query.
- Caveat: with 36 questions one question moves a metric by about 0.03, so small differences
  are noise. Growing the question set is the next step before trusting finer comparisons.

## Status
Done: ingestion (PDF and SEC HTML, chunking, embeddings, pgvector), hybrid retrieval, evals, cited Q&A.
Next: structured extraction, review queue, UI.
