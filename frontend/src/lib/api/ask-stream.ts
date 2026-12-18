import { API_MODE, askQuestion, validateQuestion } from "./client";
import { ApiError } from "./errors";
import { detailOf } from "./http";
import { mockAskStream } from "./mock-stream";
import { eventsFromBody, incomplete } from "./stream-events";
import type { AskStreamEvent } from "./stream-types";
import type { AskRequest } from "./types";

const isAbort = (cause: unknown) => cause instanceof DOMException && cause.name === "AbortError";

/** The live call, with `fetch` injectable for tests. */
export async function* liveAskStream(
  request: AskRequest,
  signal: AbortSignal | undefined,
  fetcher: typeof fetch,
): AsyncGenerator<AskStreamEvent> {
  let res: Response;
  try {
    res = await fetcher("/api/ask/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(request),
      signal,
      cache: "no-store",
    });
  } catch (cause) {
    if (isAbort(cause)) throw cause;
    throw new ApiError(0, "Network error");
  }

  if (!res.ok) {
    // An older backend without the stream endpoint: fall back to the single-shot answer.
    if (res.status === 404 || res.status === 405) {
      yield { type: "final", response: await askQuestion(request, signal) };
      return;
    }
    const body: unknown = await res.json().catch(() => null);
    throw new ApiError(res.status, detailOf(body));
  }
  if (!res.body) throw incomplete("The server did not stream an answer.");
  yield* eventsFromBody(res.body);
}

/**
 * Asks a question and yields the answer as it is written: stage changes, draft tokens, then one
 * `final`. Throws an `ApiError` for HTTP errors, an `error` event or a broken stream, and an
 * `AbortError` when `signal` aborts (which also aborts the request, so the server stops generating).
 */
export async function* askStream(
  request: AskRequest,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): AsyncGenerator<AskStreamEvent> {
  const invalid = validateQuestion(request.question);
  if (invalid) throw new ApiError(422, invalid);
  const body = { ...request, question: request.question.trim() };
  yield* API_MODE === "live" ? liveAskStream(body, signal, fetcher) : mockAskStream(body, signal);
}
