import { conflictFixture, foundFixture, notFoundFixture } from "./fixtures";
import { pickScenario } from "./mock";
import { eventsFromBody } from "./stream-events";
import type { AskStreamEvent, StreamStage } from "./stream-types";
import type { AskRequest, AskResponse } from "./types";

/**
 * Mock answer streams. They build real Server-Sent Events bytes and read them back through the same
 * parser and event rules as live mode, so the demo exercises the real client path, including its
 * errors. Keywords pick the scenario (see `pickScenario`):
 *
 * - found: stages, tokens, `final` with two citations
 * - not-found: a confident-sounding draft that `final` corrects to "not found"
 * - conflict: tokens, then `checking_conflicts`, then `final` with a conflict card
 * - error: some tokens, then an `error` event
 * - drop: some tokens, then the stream just ends
 */

export interface MockStreamPace {
  /** Pause per stage, ms. */
  stageMs: Record<Exclude<StreamStage, "checking_conflicts">, number>;
  conflictCheckMs: number;
  /** Base pause between tokens and extra pause per character, ms. */
  tokenMs: number;
  perCharMs: number;
}

export const HUMAN_PACE: MockStreamPace = {
  stageMs: { retrieving: 900, screening: 1100, answering: 600 },
  conflictCheckMs: 1300,
  tokenMs: 22,
  perCharMs: 7,
};

export const INSTANT_PACE: MockStreamPace = {
  stageMs: { retrieving: 0, screening: 0, answering: 0 },
  conflictCheckMs: 0,
  tokenMs: 0,
  perCharMs: 0,
};

const NOT_FOUND_DRAFT =
  "Hertz does not break its revenue down by customer, and none of the filings provided describes a single customer as material, so there is no customer concentration to report. The largest corporate accounts are mentioned only in general terms.";

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** Splits text into word-sized tokens that keep their trailing space, like a model's output. */
export function tokenize(text: string): string[] {
  return text.match(/\S+\s*|\s+/g) ?? [];
}

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    if (ms <= 0) return resolve();
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

/** The text the server would send for a scenario, paced like a real answer. */
async function* script(
  request: AskRequest,
  pace: MockStreamPace,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const scenario = pickScenario(request.question);
  // Each stage is announced first; its work (the pause) follows.
  for (const name of ["retrieving", "screening", "answering"] as const) {
    yield sse("status", { stage: name });
    await sleep(pace.stageMs[name], signal);
  }

  const draft: Record<typeof scenario, string> = {
    found: foundFixture.text,
    conflict: conflictFixture.text,
    "not-found": NOT_FOUND_DRAFT,
    error: foundFixture.text,
    drop: foundFixture.text,
  };
  let tokens = tokenize(draft[scenario]);
  if (scenario === "error") tokens = tokens.slice(0, 14);
  if (scenario === "drop") tokens = tokens.slice(0, 11);

  for (const token of tokens) {
    yield sse("token", { text: token });
    await sleep(pace.tokenMs + pace.perCharMs * token.length, signal);
  }

  if (scenario === "error") {
    yield sse("error", { detail: "LLM backend unavailable" });
    return;
  }
  if (scenario === "drop") return; // the connection just ends: no final, no error

  const finals: Record<"found" | "conflict" | "not-found", AskResponse> = {
    found: foundFixture,
    conflict: conflictFixture,
    "not-found": notFoundFixture,
  };
  if (scenario === "conflict") {
    yield sse("status", { stage: "checking_conflicts" });
    await sleep(pace.conflictCheckMs, signal);
  }
  yield sse("final", finals[scenario]);
}

/** Wraps the script in a byte stream, cut into uneven pieces so chunk boundaries are exercised. */
function bodyFrom(chunks: AsyncGenerator<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let pending: Uint8Array = new Uint8Array();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (pending.length === 0) {
          const next = await chunks.next();
          if (next.done) return controller.close();
          pending = encoder.encode(next.value);
        }
        // Occasionally split an event in two, even in the middle of a multi-byte character.
        const cut = pending.length > 12 && pending[3] % 3 === 0 ? 7 : pending.length;
        controller.enqueue(pending.slice(0, cut));
        pending = pending.slice(cut);
      } catch (cause) {
        controller.error(cause);
      }
    },
    cancel() {
      void chunks.return(undefined);
    },
  });
}

export function mockAskStream(
  request: AskRequest,
  signal?: AbortSignal,
  pace: MockStreamPace = HUMAN_PACE,
): AsyncGenerator<AskStreamEvent> {
  return eventsFromBody(bodyFrom(script(request, pace, signal)));
}
