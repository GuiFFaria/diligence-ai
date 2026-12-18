# diligence-ai frontend

Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + beUI motion components.
Ships three screens: **Ask** (questions with clickable citations, conflict and warning
callouts, a not-found state), **Extraction** (the four extracted fields per document, with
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

`NEXT_PUBLIC_API_MODE=mock` (or unset) serves fixtures from `src/lib/api/fixtures.ts`
after a ~3 s delay. The fixture is picked from keywords in the question:

| Question contains | Result |
| --- | --- |
| `error`, `fail`, `502`, `down` | 502 "LLM backend unavailable" |
| `conflict`, `debt`, `loan`, `borrowings` | answer with a warning and a conflict card |
| `missing`, `unknown`, `not found`, `nothing` | `found: false`, calm "not found" state |
| anything else | found answer with two citations |

The empty state also has four starter prompts, one per state.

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
- `src/components/ask/`: Ask screen; `AnswerBody` renders from a response and takes a
  `streaming` flag, so a token stream can be added by growing `response.text`
- `src/components/shell/`: sidebar / app shell
