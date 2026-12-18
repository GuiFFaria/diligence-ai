import { describe, expect, it } from "vitest";
import { askStream, liveAskStream } from "./ask-stream";
import { ApiError, STREAM_INCOMPLETE } from "./errors";
import { foundFixture } from "./fixtures";
import { HUMAN_PACE, INSTANT_PACE, mockAskStream, tokenize } from "./mock-stream";
import { eventsFromBody } from "./stream-events";
import type { AskStreamEvent } from "./stream-types";

const enc = new TextEncoder();
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const final = sse("final", foundFixture);

function body(chunks: (string | Error)[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i >= chunks.length) return controller.close();
      const next = chunks[i++];
      if (next instanceof Error) controller.error(next);
      else controller.enqueue(enc.encode(next));
    },
  });
}

async function run(source: AsyncGenerator<AskStreamEvent>) {
  const events: AskStreamEvent[] = [];
  try {
    for await (const e of source) events.push(e);
    return { events, error: null as unknown };
  } catch (error) {
    return { events, error };
  }
}

describe("eventsFromBody", () => {
  it("yields status and tokens, ends on final", async () => {
    const { events, error } = await run(
      eventsFromBody(
        body([
          sse("status", { stage: "retrieving" }),
          sse("status", { stage: "answering" }),
          sse("token", { text: "Hello " }),
          sse("token", { text: "world" }),
          final,
        ]),
      ),
    );
    expect(error).toBeNull();
    expect(events.map((e) => e.type)).toEqual(["status", "status", "token", "token", "final"]);
    expect(events.at(-1)).toMatchObject({ type: "final", response: { found: true } });
  });

  it("ignores unknown events, unknown stages and malformed non-terminal events", async () => {
    const { events, error } = await run(
      eventsFromBody(
        body([
          sse("heartbeat", {}),
          sse("status", { stage: "thinking-really-hard" }),
          "event: token\ndata: not json\n\n",
          sse("token", { text: 5 }),
          sse("token", { text: "ok" }),
          final,
        ]),
      ),
    );
    expect(error).toBeNull();
    expect(events.map((e) => e.type)).toEqual(["token", "final"]);
  });

  it("an error event throws: the LLM being down maps to 502, anything else to 500", async () => {
    const down = await run(eventsFromBody(body([sse("token", { text: "x" }), sse("error", { detail: "LLM backend unavailable" })])));
    expect(down.error).toMatchObject({ status: 502, message: "LLM backend unavailable" });
    expect(down.events).toHaveLength(1); // the partial draft was delivered; the consumer discards it

    const other = await run(eventsFromBody(body([sse("error", { detail: "Internal error" })])));
    expect(other.error).toMatchObject({ status: 500 });
    const bare = await run(eventsFromBody(body([sse("error", {})])));
    expect(bare.error).toMatchObject({ status: 500, message: "Internal error" });
  });

  it("a stream that ends without final or error is incomplete, however many tokens came", async () => {
    const { events, error } = await run(
      eventsFromBody(body([sse("status", { stage: "answering" }), sse("token", { text: "partial" })])),
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(STREAM_INCOMPLETE);
    expect(events.some((e) => e.type === "final")).toBe(false);
  });

  it("an empty stream is incomplete", async () => {
    expect((await run(eventsFromBody(body([])))).error).toMatchObject({ status: STREAM_INCOMPLETE });
  });

  it("a final that cannot be read is a broken stream, not a silent success", async () => {
    const bad = await run(eventsFromBody(body([sse("final", { text: "x" })])));
    expect(bad.error).toMatchObject({ status: STREAM_INCOMPLETE });
    const garbled = await run(eventsFromBody(body(["event: final\ndata: {oops\n\n"])));
    expect(garbled.error).toMatchObject({ status: STREAM_INCOMPLETE });
  });

  it("a read failure in the middle (dropped connection) is incomplete", async () => {
    const { error } = await run(eventsFromBody(body([sse("token", { text: "a" }), new TypeError("network error")])));
    expect(error).toMatchObject({ status: STREAM_INCOMPLETE });
  });

  it("delivers a final that has no trailing blank line", async () => {
    const { events, error } = await run(eventsFromBody(body([final.trimEnd()])));
    expect(error).toBeNull();
    expect(events.at(-1)?.type).toBe("final");
  });

  it("stops at the first terminal event and ignores anything after it", async () => {
    const { events } = await run(eventsFromBody(body([final, sse("token", { text: "late" }), sse("error", { detail: "late" })])));
    expect(events.map((e) => e.type)).toEqual(["final"]);
  });

  it("lets an abort through unchanged", async () => {
    const { error } = await run(eventsFromBody(body([new DOMException("Aborted", "AbortError")])));
    expect(error).toBeInstanceOf(DOMException);
  });
});

describe("liveAskStream", () => {
  const request = { question: "What is the revolver size?" };
  const respond = (init: ResponseInit & { text?: string }) =>
    (async () => new Response(init.text ?? null, init)) as unknown as typeof fetch;

  it("posts to the same-origin stream route and reads the events", async () => {
    let seen: { url: string; init?: RequestInit } | null = null;
    const fetcher = (async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response(body([sse("token", { text: "hi" }), final]), {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    }) as unknown as typeof fetch;
    const { events } = await run(liveAskStream(request, undefined, fetcher));
    expect(seen).not.toBeNull();
    expect(seen!.url).toBe("/api/ask/stream");
    expect(JSON.parse(seen!.init!.body as string)).toEqual(request);
    expect(events.map((e) => e.type)).toEqual(["token", "final"]);
  });

  it("passes the abort signal to fetch, so aborting cancels the request", async () => {
    const controller = new AbortController();
    let signal: AbortSignal | null | undefined;
    const fetcher = (async (_url: string, init?: RequestInit) => {
      signal = init?.signal;
      throw new DOMException("Aborted", "AbortError");
    }) as unknown as typeof fetch;
    controller.abort();
    const { error } = await run(liveAskStream(request, controller.signal, fetcher));
    expect(signal).toBe(controller.signal);
    expect((error as DOMException).name).toBe("AbortError");
  });

  it("an HTTP error before any event (422) becomes an ApiError with the server's detail", async () => {
    const { error } = await run(
      liveAskStream(request, undefined, respond({ status: 422, text: JSON.stringify({ detail: "Question too short" }) })),
    );
    expect(error).toMatchObject({ status: 422, message: "Question too short" });
  });

  it("an unreachable server is status 0", async () => {
    const fetcher = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect((await run(liveAskStream(request, undefined, fetcher))).error).toMatchObject({ status: 0 });
  });

  it("a 200 without a body is incomplete", async () => {
    const { error } = await run(liveAskStream(request, undefined, respond({ status: 200 })));
    expect(error).toMatchObject({ status: STREAM_INCOMPLETE });
  });
});

describe("askStream validation", () => {
  it("refuses a too-short question before any request", async () => {
    const { error } = await run(askStream({ question: "hi" }));
    expect(error).toMatchObject({ status: 422 });
  });
});

describe("mock streams", () => {
  const collect = (question: string) => run(mockAskStream({ question }, undefined, INSTANT_PACE));
  const draftOf = (events: AskStreamEvent[]) =>
    events.flatMap((e) => (e.type === "token" ? [e.text] : [])).join("");

  it("found: ordered stages, tokens that add up to the answer, then final with citations", async () => {
    const { events, error } = await collect("What are the depreciation risks?");
    expect(error).toBeNull();
    const stages = events.flatMap((e) => (e.type === "status" ? [e.stage] : []));
    expect(stages).toEqual(["retrieving", "screening", "answering"]);
    expect(draftOf(events)).toBe(foundFixture.text);
    expect(events.at(-1)).toMatchObject({ type: "final", response: { found: true } });
  });

  it("not found: the draft reads like an answer and final corrects it", async () => {
    const { events } = await collect("What did the CEO say about the unknown subsidiary?");
    const last = events.at(-1);
    expect(draftOf(events).length).toBeGreaterThan(50);
    expect(last).toMatchObject({ type: "final", response: { found: false, citations: [] } });
    expect(draftOf(events)).not.toBe((last as { response: { text: string } }).response.text);
  });

  it("conflict: checking_conflicts comes after the last token, then final with a conflict", async () => {
    const { events } = await collect("Is there any outstanding debt?");
    const types = events.map((e) => (e.type === "status" ? e.stage : e.type));
    expect(types.at(-2)).toBe("checking_conflicts");
    expect(types.lastIndexOf("token")).toBeLessThan(types.indexOf("checking_conflicts"));
    expect((events.at(-1) as { response: { conflicts: unknown[] } }).response.conflicts).toHaveLength(1);
  });

  it("error: some tokens, then an error as the live client would raise it", async () => {
    const { events, error } = await collect("Trigger a backend error");
    expect(events.some((e) => e.type === "token")).toBe(true);
    expect(events.some((e) => e.type === "final")).toBe(false);
    expect(error).toMatchObject({ status: 502 });
  });

  it("drop: some tokens, then the stream ends with neither final nor error", async () => {
    const { events, error } = await collect("Simulate a dropped connection");
    expect(events.some((e) => e.type === "token")).toBe(true);
    expect(error).toMatchObject({ status: STREAM_INCOMPLETE });
  });

  it("aborting stops the stream", async () => {
    const controller = new AbortController();
    const stream = mockAskStream({ question: "What are the depreciation risks?" }, controller.signal, {
      ...HUMAN_PACE,
      stageMs: { retrieving: 10_000, screening: 0, answering: 0 },
    });
    const pending = run(stream);
    setTimeout(() => controller.abort(), 5);
    const { error, events } = await pending;
    expect((error as DOMException).name).toBe("AbortError");
    expect(events.some((e) => e.type === "final")).toBe(false);
  });

  it("tokenize keeps every character", () => {
    const text = "A  b\n\nc [1].";
    expect(tokenize(text).join("")).toBe(text);
  });
});
