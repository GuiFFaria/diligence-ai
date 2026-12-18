# diligence-ai frontend

Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + beUI motion components.
Ships four screens: **Ask** (questions with clickable citations, conflict and warning
callouts, a not-found state), **Data room** (upload, watch processing, delete), **Extraction** (the four extracted fields per document, with
verbatim quotes and confidence) and **Review queue** (accept or reject results the model
was unsure about).

## Run

Requires Node 20 and pnpm 12 (`corepack enable`).

```bash
pnpm install
pnpm dev          # http://localhost:3000, mock mode by default
```

Other scripts: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (vitest), `pnpm build`.

## Mock mode (default)

`NEXT_PUBLIC_API_MODE=mock` (or unset) serves fixtures from `src/lib/api/fixtures.ts`. Answers
stream like the live API does (see "Streaming answers" below). The scenario is picked from
keywords in the question:

| Question contains | Result |
| --- | --- |
| `error`, `fail`, `502`, `down` | a few tokens, then an `error` event ("LLM backend unavailable") |
| `dropped`, `disconnect`, `disconnected`, `interrupted`, `cut off` (after the conflict and not-found keywords are checked) | a few tokens, then the stream just ends (no `final`, no `error`) |
| `conflict`, `debt`, `loan`, `borrowings` | answer, "checking conflicts", then `final` with a warning and a conflict card |
| `missing`, `unknown`, `not found`, `nothing` | a confident draft that `final` corrects to `found: false` |
| anything else | found answer with two citations |

The empty state also has five starter prompts, one per state.

## Live mode

Set the mode and start the backend (port 8010; 8000 is taken on this machine):

```bash
# backend, from a checkout that has POST /ask with conflicts
git worktree add ../diligence-ai-be feat/conflict-detection
cd ../diligence-ai-be/backend && uv run uvicorn diligence_ai.api.main:app --port 8010
```

```bash
# frontend/.env.local
NEXT_PUBLIC_API_MODE=live
API_URL=http://localhost:8010   # default
```

The browser calls `/api/ask` (`src/app/api/ask/route.ts`), which proxies to
`${API_URL}/ask`, so no CORS setup is needed. Backend statuses (422, 502) pass through;
an unreachable backend is reported as 502.

## Extraction and Review queue

Both screens use the same mock/live switch as Ask. In live mode the browser calls
same-origin proxies under `src/app/api/` (`documents`, `extraction-fields`, `extractions`,
`extractions/[id]`, `extractions/[id]/review`), all built on `src/lib/api/proxy.ts`. They
forward `API_URL` responses with the status and body untouched, so 404, 409 and 422 reach
the client intact. An unreachable backend is a 502.

**Extraction** (`/extraction`): pick a document (only `ready` ones are listed) and see
the four fields with their status, review badge, items, confidence, verbatim quote and
document / section / page. Low-confidence items explain their `flags` in plain language
(`src/lib/extraction/flags.ts`). The page shows validated information: accepted and auto-accepted results in full (low-confidence flags read as a calm note, since a person checked), results still awaiting review with a "not yet validated" note, and rejected results as a placeholder without their items. "In context" opens the shared quote panel
(`components/shared/passage-panel.tsx`, also used by Ask). "N unverifiable items dropped" is
the backend's `rejected` count.

**Review queue** (`/review`): every `needs_review` result across documents, failed runs
first, then the most low-confidence items. The nav badge shows the count.

- The review request sends the `extracted_at` exactly as it was loaded (kept as an opaque
  string; never round-tripped through `Date`).
- A `409` is never retried. The result is reloaded; if its `extracted_at` changed you get
  "This result was re-extracted since you opened it", and you decide again.
- A failed run cannot be accepted: Accept is disabled with the reason, Reject works.
- `review_history` shows as a "Previous review" note.
- Saving is optimistic only for the count: the item shows "Saving" and stays listed until
  the server confirms; on any error the count rolls back.
- Shortcuts (ignored while typing in the note box, or with a modifier key): `J` next,
  `K` previous, `A` accept, `R` reject, `N` focus the note, `Esc` leaves the note.

### Mock fixtures

Fixtures live in `src/lib/api/extraction-fixtures.ts` and are kept in memory, so
decisions last until you reload the page.

| To see | Do this |
| --- | --- |
| Found, high and low confidence items, flags | Extraction, `ford-10k`, Covenants |
| Failed field ("needs re-run") | Extraction, `ford-10k`, Revenue concentration |
| Not-found field (calm) | Extraction, `hertz-10k`, Revenue concentration |
| "N unverifiable items dropped" | `ford-10k` Covenants / Key risks |
| No extraction yet | Extraction, `northwind-cim` |
| Hidden non-ready documents | `acme-credit-agreement` (processing), `scanned-appendix` (failed) |
| Auto-accepted / accepted / rejected badges | `ford-10k` Change of control; `boeing-10k` Covenants; `boeing-10k` Key risks |
| Previous-review note | Review queue, `hertz-10k` Key risks |
| 409 stale result | Review queue, `hertz-10k` Covenants, press Accept or Reject. The mock re-extracts it on the first attempt; reviewing again works |
| Failed run cannot be accepted | Review queue, `ford-10k` Revenue concentration (Accept is disabled) |
| Empty queue | Decide all seven results |

### Live mode against the real backend

```bash
# backend/
uv run uvicorn diligence_ai.api.main:app --port 8010
# frontend/.env.local
NEXT_PUBLIC_API_MODE=live
```

Reviewing in live mode writes real decisions and the API has no way to undo one, so use a
throwaway database if you want to try accept / reject.

## Streaming answers

Ask uses `POST /ask/stream` (Server-Sent Events). What you see:

1. **Stages.** Until the first token, the turn shows what the pipeline is doing (searching,
   screening, writing) and how long it has been, so the retrieve and screen phase does not look
   frozen. `checking_conflicts` shows under the text if it is still running after the last token.
2. **Draft.** Tokens appear as they are written, marked **"Writing… unverified draft"** (dashed
   rule, softer text). A draft has no citation chips (an inline `[1]` is plain text), no sources,
   warnings or conflict cards.
3. **Final.** `final` replaces the draft with `final.text` and brings the only citations, `found`,
   warnings and conflicts (`turn.response` is set from `final` alone; `turn.draft` is a separate
   field). The text keeps its type and position; a warning banner eases open instead of pushing
   the text. If the draft is corrected to "not found", the card says a draft was withdrawn.
4. **Failure.** An `error` event, a dropped connection or a stream that ends without `final` puts
   the turn in the error state with the usual **Try again**; the partial draft is discarded, not
   shown. ("The answer was cut off" is the dropped-stream wording.)
5. **Cancel and retry.** Leaving the screen aborts every stream (the proxy aborts the upstream
   request, so the server stops generating). Retrying aborts the old stream of that turn first, so a
   turn never has two.
6. **Saved conversations.** Tokens are written to memory only; a draft is never stored. A page
   reloaded mid-stream comes back as "Request interrupted" with retry.

Code: `src/lib/api/sse.ts` (parser: chunk boundaries, split UTF-8, CRLF, unknown events, a last
event without a blank line), `stream-events.ts` (event contract and error mapping),
`ask-stream.ts` (live client; falls back to `/api/ask` if the backend has no stream endpoint),
`mock-stream.ts`, and `components/ask/turn-stream.ts` / `turn-runner.ts` (the state machine and
the one-stream-per-turn runner).

**Live proxy.** `src/app/api/ask/stream/route.ts` validates the body (JSON, `question` string, 16 KB
cap) and relays the upstream body untouched with `Content-Type: text/event-stream` and
`Cache-Control: no-cache, no-transform`. The upstream call is aborted when the browser request is,
and by a 5 minute ceiling on the whole stream (answers take up to about 45 s). Validation errors
from the backend (422) pass through as normal HTTP errors.

## Data room

`/data-room` is where documents come in: drag files onto the drop area or use **Choose files**
(a real button and file input, so it works from the keyboard). PDF, HTM and HTML, several at
once, each with its own row and progress.

- **Checks.** The browser rejects a wrong extension, an empty file or one over 30 MB at once
  (`src/lib/documents/validate.ts`). That is only for fast feedback: the server is the source of
  truth, so its 415 / 413 / 400 / 409 / 422 / 502 answers are shown too, in plain words
  (`src/lib/documents/messages.ts`; for a `409` the backend's own `detail` is shown, since it names
  the existing document and says whether the content or only the name matched). A refused file
  never affects the others.
- **Progress.** Uploads use XHR (`src/lib/api/upload-xhr.ts`) because `fetch` has no upload
  progress.
- **Processing.** After the `202` the document is `processing`. One poller
  (`src/lib/documents/poller.ts`) reloads `GET /documents` while anything is processing, with
  backoff (1.5 s, 2 s, 3 s, 5 s, then every 8 s), pauses while the tab is hidden, tolerates a few
  failed checks before showing "lost contact" with a Refresh button, and stops on unmount.
  Status changes are announced in a polite live region; status is always text plus icon.
- **Retry.** A `failed` document shows the server's `error` and a Retry button. The File is kept in
  memory for the session, so Retry re-uploads it (the server replaces a failed document with the
  same name). After a reload the file is gone: Retry says so and opens the picker.
- **Delete.** A confirmation dialog says what is removed (document, passages, extractions and
  review decisions, stored file) and that it cannot be undone. `409` (still processing) is shown
  in the dialog as "try again shortly"; `404` removes the row. After a delete the review queue is
  reloaded so the count in the nav is right.
- Ready documents link to **Extraction** (`/extraction?document=<name>`, preselected). Only
  `ready` documents are offered on the Extraction screen.

### Mock behaviours

Mock mode (the default) keeps documents in memory (`src/lib/api/documents-mock.ts`), shared with
the Extraction screen, so an uploaded document shows up there once it is ready. Reloading resets.

| To see | Do this |
| --- | --- |
| Upload progress, then processing, then ready | Upload any small `.pdf` / `.html` (ready after about 6.5 s) |
| Failed with an error and Retry | Upload a file whose name contains `fail`, e.g. `scan-fail.pdf` (fails after about 4 s; Retry fails again) |
| 415 wrong type | Pick a `.txt` (blocked in the browser first); the mock itself also answers 415 |
| 413 too large | A file over 30 MB |
| 400 empty | An empty `.pdf` |
| 409 same content | Upload the same file twice (same name and size) |
| 409 same name, different content | Upload another file with the same name, or the same name as a seeded one (`ford-10k.htm`) |
| 502 | A file whose name contains `502` |
| 409 on delete | Delete `acme-credit-agreement` (seeded, stays `processing`) |
| Empty state | Delete all documents |
| Retry replaces a failed document | Retry `scan-fail.pdf` after it failed |

### Live mode

Documents go through same-origin proxies (`/api/documents`, `/api/documents/[id]`), built on
`src/lib/api/proxy.ts`. The upload is streamed to the backend without buffering (`duplex: "half"`,
5 minute timeout) and status and body pass through untouched. Set `NEXT_PUBLIC_API_MODE=live`
with the backend on port 8010 and Ollama running; with Ollama stopped an upload ends `failed`
with an explanation, which is a useful state to demo.

## Saved conversations

Conversations are stored in this browser's `localStorage` (key
`diligence-ai:conversations:v1`, last 50). Reloading restores the last conversation,
the History tab lists older ones, and "New conversation" starts a fresh one. A
request still running when the page closes comes back as "Request interrupted".
There is no server-side storage yet; clear it by deleting conversations in History
or removing that key.

## Logo

The `[d]` mark is `src/components/logo.tsx` (theme-aware) with a static copy in
`src/app/icon.svg` for the favicon.

## Layout

- `src/lib/api/`: contract types, client, mock + fixtures
- `src/lib/extraction/`: flags, defensive `data` reading, queue reducer, review rules and
  keyboard shortcuts (all unit tested)
- `src/components/extraction/`, `src/components/review/`, `src/components/shared/`
- `src/lib/citations.ts`: turns `[1][3]` markers into citation chips (tested)
- `src/components/ask/`: Ask screen; `AnswerBody` renders only a verified `final` response, the
  streamed draft has its own `DraftBody`
- `src/components/data-room/`, `src/lib/documents/`: Data room screen, poller, validation, list state
- `src/components/shell/`: sidebar / app shell
