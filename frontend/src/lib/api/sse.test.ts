import { describe, expect, it } from "vitest";
import { createSseParser, readSse, type SseMessage } from "./sse";

const parse = (chunks: string[]): SseMessage[] => {
  const p = createSseParser();
  return [...chunks.flatMap((c) => p.push(c)), ...p.end()];
};

const one = 'event: token\ndata: {"text":"Hi"}\n\n';

describe("createSseParser", () => {
  it("parses a plain event", () => {
    expect(parse([one])).toEqual([{ event: "token", data: '{"text":"Hi"}' }]);
  });

  it("parses several events in one chunk", () => {
    expect(parse([one + 'event: status\ndata: {"stage":"answering"}\n\n'])).toHaveLength(2);
  });

  it("handles an event split at every possible byte boundary", () => {
    const text = one + 'event: final\ndata: {"a":1}\n\n';
    for (let i = 1; i < text.length; i++) {
      expect(parse([text.slice(0, i), text.slice(i)])).toEqual([
        { event: "token", data: '{"text":"Hi"}' },
        { event: "final", data: '{"a":1}' },
      ]);
    }
  });

  it("handles one character per chunk", () => {
    expect(parse([...one])).toEqual([{ event: "token", data: '{"text":"Hi"}' }]);
  });

  it("accepts CRLF line endings, also when the CR and LF arrive in different chunks", () => {
    const crlf = one.replace(/\n/g, "\r\n");
    expect(parse([crlf])).toEqual([{ event: "token", data: '{"text":"Hi"}' }]);
    for (let i = 1; i < crlf.length; i++) {
      expect(parse([crlf.slice(0, i), crlf.slice(i)])).toHaveLength(1);
    }
  });

  it("accepts bare CR line endings", () => {
    expect(parse([one.replace(/\n/g, "\r")])).toEqual([{ event: "token", data: '{"text":"Hi"}' }]);
  });

  it("joins multiple data lines with a newline and defaults the event name to message", () => {
    expect(parse(["data: a\ndata: b\n\n"])).toEqual([{ event: "message", data: "a\nb" }]);
  });

  it("ignores comments, unknown fields and retry/id", () => {
    expect(parse([": keep-alive\nid: 7\nretry: 100\nfoo: bar\nevent: x\ndata: 1\n\n"])).toEqual([
      { event: "x", data: "1" },
    ]);
  });

  it("strips only one leading space from a value", () => {
    expect(parse(["data:  two\n\n"])[0].data).toBe(" two");
    expect(parse(["data:none\n\n"])[0].data).toBe("none");
  });

  it("emits nothing for a blank line with no data, and skips a stray blank line between events", () => {
    expect(parse(["\n\n", "event: only-name\n\n"])).toEqual([]);
  });

  it("delivers a final event that has no trailing blank line when the stream ends", () => {
    expect(parse(['event: final\ndata: {"ok":true}'])).toEqual([{ event: "final", data: '{"ok":true}' }]);
    expect(parse(['event: final\ndata: {"ok":true}\n'])).toEqual([{ event: "final", data: '{"ok":true}' }]);
  });

  it("does not deliver an event twice", () => {
    const p = createSseParser();
    expect(p.push("data: 1\n\n")).toHaveLength(1);
    expect(p.end()).toEqual([]);
  });

  it("strips a byte order mark at the start", () => {
    expect(parse(["﻿data: 1\n\n"])).toEqual([{ event: "message", data: "1" }]);
  });
});

function bodyOf(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(chunks[i++]);
      else controller.close();
    },
  });
}

async function collect(body: ReadableStream<Uint8Array>): Promise<SseMessage[]> {
  const out: SseMessage[] = [];
  for await (const m of readSse(body)) out.push(m);
  return out;
}

describe("readSse", () => {
  const text = 'event: token\ndata: {"text":"café 💶 日本"}\n\nevent: final\ndata: {"text":"ok"}\n\n';
  const bytes = new TextEncoder().encode(text);

  it("decodes multi-byte characters that are split across chunks", async () => {
    // Split at every byte, including inside é (2 bytes), the euro emoji (4) and kanji (3).
    for (let i = 1; i < bytes.length; i++) {
      const messages = await collect(bodyOf([bytes.slice(0, i), bytes.slice(i)]));
      expect(JSON.parse(messages[0].data).text).toBe("café 💶 日本");
      expect(messages).toHaveLength(2);
    }
  });

  it("works byte by byte", async () => {
    const messages = await collect(bodyOf([...bytes].map((b) => Uint8Array.of(b))));
    expect(messages.map((m) => m.event)).toEqual(["token", "final"]);
  });

  it("flushes a last event without a blank line", async () => {
    const tail = new TextEncoder().encode('event: final\ndata: {"x":1}');
    expect(await collect(bodyOf([tail]))).toEqual([{ event: "final", data: '{"x":1}' }]);
  });

  it("cancels the underlying stream when the consumer stops early", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode("data: 1\n\n"));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const _ of readSse(body)) {
      void _;
      break;
    }
    expect(cancelled).toBe(true);
  });
});
