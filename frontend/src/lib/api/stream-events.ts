import { ApiError, STREAM_INCOMPLETE } from "./errors";
import { readSse, type SseMessage } from "./sse";
import { isAskResponse, isStage, type AskStreamEvent } from "./stream-types";

const isAbort = (cause: unknown) => cause instanceof DOMException && cause.name === "AbortError";

export const incomplete = (message: string) => new ApiError(STREAM_INCOMPLETE, message);

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

/**
 * Turns server events into `AskStreamEvent`s and enforces the stream's contract: exactly one
 * `final` or one `error`, last. An `error` event throws; a stream that ends with neither throws
 * `STREAM_INCOMPLETE`. Unknown events are ignored. Nothing after the terminal event is read.
 */
export async function* eventsFromMessages(
  messages: AsyncIterable<SseMessage>,
): AsyncGenerator<AskStreamEvent> {
  try {
    for await (const { event, data } of messages) {
      const payload = parseJson(data);
      const body = typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>) : null;
      switch (event) {
        case "status":
          if (body && isStage(body.stage)) yield { type: "status", stage: body.stage };
          break;
        case "token":
          if (body && typeof body.text === "string") yield { type: "token", text: body.text };
          break;
        case "final":
          if (!isAskResponse(payload)) throw incomplete("The server sent an answer this page could not read.");
          yield { type: "final", response: payload };
          return;
        case "error": {
          const detail = typeof body?.detail === "string" ? body.detail : "";
          // The backend's two details: the LLM being down maps to the same 502 as the non-streaming call.
          throw detail === "LLM backend unavailable"
            ? new ApiError(502, detail)
            : new ApiError(500, detail || "Internal error");
        }
        default:
          break; // unknown events are ignored
      }
    }
  } catch (cause) {
    if (cause instanceof ApiError || isAbort(cause)) throw cause;
    throw incomplete("The connection was lost while the answer was being written.");
  }
  throw incomplete("The stream ended without an answer.");
}

/** Events from a response body of `text/event-stream`. */
export function eventsFromBody(body: ReadableStream<Uint8Array>): AsyncGenerator<AskStreamEvent> {
  return eventsFromMessages(readSse(body));
}
