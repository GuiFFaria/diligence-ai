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

Conflicting passages: after screening, a second model call checks the retrieved passages for
incompatible claims about the same fact (for example a seller deck saying "no borrowings"
while an audited note shows $40 million of term loans). The response carries `conflicts`, each
with the fact in dispute, a one-sentence summary and the verbatim quote from each side, plus
a warning. A conflict is only reported when both quotes really appear in their passages and
the model gave an explanation, which removes invented conflicts. It runs alongside the answer,
so it adds no measurable latency.

Conflict detection results (`uv run python ../evals/conflict_detection.py`):

| split | conflicts caught | false alarms on consistent pairs |
|---|---|---|
| dev (used to tune the prompt) | 3/3 | 1/3 |
| test (seen once before tuning) | 9/10 | 1/10 |
| holdout (written after tuning, never tuned on) | 7/8 | 2/12 |
| real retrieved passages from the filings | n/a | 1/18 flagged, a false alarm |

Limits: it is advisory. It only works when the contradicting passage was retrieved, and the
7B model both misses conflicts and raises false alarms, most often when passages come from
different companies. Small samples written by us. A second "do these really contradict?"
model pass was tried and removed because it was right on only 4 of 7 pairs.

### Streaming answers: `POST /ask/stream`
Same request body and the same pipeline as `POST /ask` (retrieve, screen, answer, check
conflicts; the code is shared, only the model call differs), delivered as Server-Sent Events so
the UI can show text while the 7B model is still writing. `POST /ask` is unchanged.

Response: HTTP 200, `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`.
Each event is `event: <name>` + one `data: <single-line JSON>` line + a blank line. Events:

| event | data | when |
| --- | --- | --- |
| `status` | `{"stage": "retrieving" \| "screening" \| "answering" \| "checking_conflicts"}` | A stage starts. `checking_conflicts` only appears if the check is still running after the last token. |
| `token` | `{"text": "..."}` | Zero or more times, between `answering` and the end. Concatenate to get the **draft**. |
| `final` | The same JSON as `POST /ask`: `text, found, citations, warnings, conflicts` | Exactly once, last, on success. **Authoritative.** |
| `error` | `{"detail": "..."}` | Exactly once, last, instead of `final`, if anything fails after the stream began. |

Every stream ends with exactly one `final` or one `error`, then the connection closes.
`detail` is `LLM backend unavailable` (Ollama down or died mid-stream) or `Internal error`.
Request validation errors (422) still come back as a normal HTTP error before any event. Because
the status line is already sent, an unavailable LLM is an `error` event here, not the 502 that
`/ask` returns.

**Draft vs final (the trade-off).** Tokens are shown before the answer can be validated, so the
draft is a preview and `final.text` replaces it. Clients must render `final` over the draft
(and use only `final.citations`, `final.found`, `final.warnings`, `final.conflicts`). Two leaks are
closed on the server so the draft rarely needs correcting: a reply starting with `NOT_FOUND` is
never emitted as tokens (the first few characters are held until they can be told apart), and an
invented `[n]` marker is held until its `]` and dropped. The draft can still differ from `final`
in whitespace after a dropped marker, and when the model answers without citing any source the
draft shows text that `final` turns into `found: false` ("I could not find this in the provided
documents."). The UI should mark the draft as unverified until `final` arrives.

**Safety order is unchanged.** Retrieval and both injection screens (regex and model) finish
before the answering call starts, and passages they exclude are not in the prompt. If nothing
survives screening the model is never called and the stream is `status` events plus `final`.
The conflict check runs on a worker thread alongside generation and its result arrives in
`final`. To keep first-token latency low on a single local Ollama it is started when the first
visible token appears (not before the answer request), and skipped on a refusal.

**Client notes.** Use `fetch` and read the body stream (browsers' `EventSource` only does GET).
A proxy should pass the body through untouched: return `new Response(upstream.body, {headers})`
with `Content-Type: text/event-stream` and `Cache-Control: no-cache, no-transform`, and do not
`await upstream.json()`. If the client disconnects the server stops generating, closes the
Ollama request and the database connection. There is no resume: after a dropped connection,
call again. Clients that sit behind a buffering proxy should rely on `X-Accel-Buffering: no`,
which is set.

Example (real run, tokens abbreviated):

```
event: status
data: {"stage": "retrieving"}

event: status
data: {"stage": "screening"}

event: status
data: {"stage": "answering"}

event: token
data: {"text": "The"}

event: token
data: {"text": " Z"}

  ... 19 more token events ...

event: status
data: {"stage": "checking_conflicts"}

event: final
data: {"text": "The Zephyr Widgets term loans bear interest at a fixed rate of 4% per annum [2].", "found": true, "citations": [{"index": 2, "document": "zz-vendor-mgmt", ...}], "warnings": [], "conflicts": []}
```

## Structured extraction

Pulls four things from each filing into validated JSON: revenue concentration, change-of-control
provisions, covenants and key risks.

```bash
cd backend
uv run python -m diligence_ai.extraction.run boeing-10k      # or no name for every document
uv run python ../evals/extraction_eval.py                    # score against hand-checked facts
```

How it avoids invented facts:

- Retrieval is scoped to one document, combining vector, keyword and a regex for the exact phrasing
  (embeddings blurred "35% of our revenues" inside a page of contract risks).
- Each item must carry a quote that appears **verbatim** in a retrieved passage (whitespace-insensitive).
  Items that fail get one retry with the failed quote shown, then are dropped.
- Numbers in the structured fields (percentages, thresholds) must appear in the quote.
- Items are `low` confidence when a number is unsupported, the quote lacks the key term or is short,
  the quote needed a retry, or the source number was corrected. Low-confidence items and failed runs
  are stored as `needs_review` for the review queue.
- Passages go through the same injection screen as Q&A.

| split | status correct | key fact found | items dropped as unverifiable |
|---|---|---|---|
| dev (Boeing) | 4/4 | 4/4 | 0 of 11 |
| test (Ford, Hertz) | 8/8 | 6/6 | 0 of 15 |

Limits, stated plainly:

- 12 field-level cases from 3 filings, so one flip moves a score by about 8 points. Treat as a smoke test.
- The test split is not clean: its first run scored 3/6 and the failures turned out to be bugs in
  quote matching (`100 %` vs `100%`, wrong passage number), which I then fixed. Boeing was used
  throughout development.
- "Key fact found" means the labelled fact appears in some item. It does not measure completeness.
  Key risks are scored by topic coverage (2 of 5 expected topics on Ford and Hertz).
- Confidence is a weak signal: high-confidence items were correct 8 of 9 times, low 4 of 5.
- Verbatim checks prove a quote exists, not that the model read it correctly.
- A 7B model needs about 20 seconds per field, so extraction runs offline, not per request.

### Document upload API

Backs the Data room screen. Uploads are ingested in the background; the request returns at once.

| endpoint | purpose |
|---|---|
| `POST /documents` | multipart field `file` (PDF or HTML). Returns `202` with the document and `status: "processing"` |
| `GET /documents` | all documents: `id, name, kind, status, error, ingested_at, chunks` |
| `GET /documents/{id}` | one document; poll until `status` is `ready` or `failed` (`error` says why) |
| `DELETE /documents/{id}` | removes the document, its chunks, its extractions and the stored upload (`204`) |

```bash
curl -F "file=@contract.pdf" http://localhost:8010/documents
curl http://localhost:8010/documents/42
curl -X DELETE http://localhost:8010/documents/42
```

Rejections: `415` wrong type (extension must be `.pdf`, `.htm` or `.html` and the bytes must match: `%PDF-` header for PDFs, an `<html>`/`<head>`/`<body>`/doctype tag for HTML), `413` over `MAX_UPLOAD_MB` (default 30), `400` empty file, `409` duplicate, `422` no `file` field.

- Stored as `data/uploads/<sha256>.<ext>` (git-ignored, `UPLOAD_DIR` to change). The client filename is only used, after sanitising, as the display name, so it cannot choose a path or overwrite a file.
- Duplicates: the same content (`409`, names the existing id) or the same name with different content (`409`; rename or delete first). A `failed` document does not block a retry: re-uploading replaces it.
- Chunks and the `ready` status are written in one transaction, so a failed run leaves no partial chunks. Failures such as Ollama being down, a corrupt file or a PDF with no text layer are stored on the document.
- `DELETE` returns `409` while a document is `processing`. It never deletes files outside the upload directory, so documents loaded by the CLI keep their source files.
- Existing documents count as `ready`; the API adds the columns on startup. On startup, documents left `processing` by a previous run are marked `failed`.

Known limits: background jobs run inside the API process, so a restart loses in-flight work (the document is then marked `failed`); there is no auth, no virus scanning and no OCR for scanned PDFs; Starlette spools the whole upload before the size check runs (a hard cap needs a reverse proxy); extraction is not triggered by upload, run it with the CLI.

### Extraction and review API

| endpoint | purpose |
|---|---|
| `GET /extraction-fields` | the four extracted fields |
| `GET /extractions?document=&review_status=` | stored results; `needs_review` is the review queue |
| `GET /extractions/{id}` | one result with items, quotes and flags |
| `POST /extractions/{id}/review` | `{"decision": "accept"\|"reject", "note": "...", "extracted_at": "..."}` records a human decision |

Review rules:

- `extracted_at` must be the value the reviewer saw. If the result was re-extracted since, the call returns `409` and nothing is recorded.
- A failed run cannot be accepted (`409`).
- Re-running extraction with identical output keeps the human decision. If the output changed, the result returns to `needs_review` and the old decision is kept in `review_history`.
- The API applies schema updates on startup.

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
Done: ingestion (PDF and SEC HTML, chunking, embeddings, pgvector), hybrid retrieval, evals, cited Q&A.
Next: structured extraction, review queue, UI.
