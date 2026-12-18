# diligence-ai frontend

Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + beUI motion components.
Currently ships the **Ask** screen: ask a question over the data room, get an answer
with clickable citations, conflict and warning callouts, and a not-found state.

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
- `src/lib/citations.ts`: turns `[1][3]` markers into citation chips (tested)
- `src/components/ask/`: Ask screen; `AnswerBody` renders from a response and takes a
  `streaming` flag, so a token stream can be added by growing `response.text`
- `src/components/shell/`: sidebar / app shell
