/**
 * A small Server-Sent Events reader for `fetch` bodies (`EventSource` only does GET).
 * Follows the WHATWG parsing rules: `\n`, `\r\n` and `\r` line endings, `:` comments, several
 * `data:` lines joined with `\n`, and an event dispatched on each blank line.
 */

export interface SseMessage {
  event: string;
  data: string;
}

export interface SseParser {
  /** Feeds decoded text; returns the events completed by it. */
  push(text: string): SseMessage[];
  /** Call once when the stream ends; flushes an event that has no trailing blank line. */
  end(): SseMessage[];
}

export function createSseParser(): SseParser {
  let buffer = "";
  let started = false;
  let event = "";
  let data: string[] = [];

  function line(text: string, out: SseMessage[]) {
    if (text === "") {
      if (data.length > 0) out.push({ event: event || "message", data: data.join("\n") });
      event = "";
      data = [];
      return;
    }
    if (text.startsWith(":")) return; // comment / keep-alive
    const colon = text.indexOf(":");
    const field = colon < 0 ? text : text.slice(0, colon);
    let value = colon < 0 ? "" : text.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
    // `id` and `retry` are not used here.
  }

  function drain(out: SseMessage[], final: boolean) {
    let start = 0;
    for (;;) {
      const rest = buffer.slice(start);
      const match = /\r\n|\r|\n/.exec(rest);
      if (!match) break;
      // A lone "\r" at the very end may be the first half of "\r\n": wait for the next chunk.
      // (With CR-only line endings, the last line of a burst is therefore delivered with the next chunk.)
      if (match[0] === "\r" && match.index + 1 === rest.length && !final) break;
      line(rest.slice(0, match.index), out);
      start += match.index + match[0].length;
    }
    buffer = buffer.slice(start);
  }

  return {
    push(text) {
      if (!started) {
        started = true;
        if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      }
      buffer += text;
      const out: SseMessage[] = [];
      drain(out, false);
      return out;
    },
    end() {
      const out: SseMessage[] = [];
      drain(out, true);
      if (buffer !== "") {
        line(buffer, out);
        buffer = "";
      }
      line("", out); // an event without a trailing blank line still counts
      return out;
    },
  };
}

/**
 * Reads a response body and yields its events as they arrive. Multi-byte characters split across
 * chunks are decoded correctly. Cancels the reader if the consumer stops early.
 */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseMessage> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  const parser = createSseParser();
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      yield* parser.push(decoder.decode(value, { stream: true }));
    }
    yield* parser.push(decoder.decode());
    yield* parser.end();
    finished = true;
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
