import { describe, expect, it } from "vitest";
import { ApiError, STREAM_INCOMPLETE } from "@/lib/api/errors";
import { foundFixture } from "@/lib/api/fixtures";
import type { AskStreamEvent } from "@/lib/api/stream-types";
import { createTurnRunner, type Frame } from "./turn-runner";
import type { TurnPatch } from "./turn-stream";

interface Write {
  turn: string;
  patch: TurnPatch;
  persist: boolean;
}

/** A stream the test drives by hand. */
function controlled() {
  const queue: (AskStreamEvent | Error | "end")[] = [];
  let wake: (() => void) | null = null;
  let aborted = false;
  async function* stream(_question: string, signal: AbortSignal): AsyncGenerator<AskStreamEvent> {
    signal.addEventListener("abort", () => {
      aborted = true;
      wake?.();
    });
    for (;;) {
      while (queue.length === 0 && !signal.aborted) await new Promise<void>((r) => (wake = r));
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const next = queue.shift()!;
      if (next === "end") return;
      if (next instanceof Error) throw next;
      yield next;
    }
  }
  return {
    stream,
    push(...items: (AskStreamEvent | Error | "end")[]) {
      queue.push(...items);
      wake?.();
    },
    get aborted() {
      return aborted;
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  const writes: Write[] = [];
  const frames: (() => void)[] = [];
  const frame: Frame = (cb) => {
    frames.push(cb);
    return () => {
      const i = frames.indexOf(cb);
      if (i >= 0) frames.splice(i, 1);
    };
  };
  const streams: ReturnType<typeof controlled>[] = [];
  const runner = createTurnRunner({
    stream: (q, signal) => {
      const s = controlled();
      streams.push(s);
      return s.stream(q, signal);
    },
    patch: (_c, turn, patch, options) => writes.push({ turn, patch, persist: options?.persist ?? true }),
    frame,
    now: () => 1000,
  });
  const runFrames = () => frames.splice(0).forEach((cb) => cb());
  return { runner, writes, streams, runFrames, frames };
}

const token = (text: string): AskStreamEvent => ({ type: "token", text });
const last = (writes: Write[]) => writes.at(-1)!.patch;

describe("createTurnRunner", () => {
  it("writes stages at once, batches tokens per frame without persisting, and persists the final", async () => {
    const { runner, writes, streams, runFrames } = setup();
    const done = runner.run("c", "t", "question here");
    await tick();
    streams[0].push({ type: "status", stage: "retrieving" }, token("Hel"), token("lo "), token("world"));
    await tick();

    // The stage was written immediately and persisted; the three tokens are still waiting for a frame.
    expect(writes.map((w) => w.patch.stage ?? w.patch.draft ?? w.patch.status)).toEqual(["pending", "retrieving"]);
    runFrames();
    const tokenWrite = writes.at(-1)!;
    expect(tokenWrite).toMatchObject({ persist: false, patch: { status: "streaming", draft: "Hello world" } });

    streams[0].push({ type: "final", response: foundFixture });
    await done;
    expect(last(writes)).toMatchObject({ status: "done", response: foundFixture, draft: undefined });
    expect(writes.at(-1)!.persist).toBe(true);
    expect(runner.isRunning("t")).toBe(false);
  });

  it("a final arriving before the frame replaces the unwritten draft outright", async () => {
    const { runner, writes, streams } = setup();
    const done = runner.run("c", "t", "question here");
    await tick();
    streams[0].push(token("draft"), { type: "final", response: foundFixture });
    await done;
    const kinds = writes.map((w) => w.patch.status);
    expect(kinds.at(-1)).toBe("done");
    expect(writes.some((w) => w.patch.draft === "draft")).toBe(false); // the draft was never shown
  });

  it("an error leaves the turn failed and discards the partial draft", async () => {
    const { runner, writes, streams, runFrames } = setup();
    const done = runner.run("c", "t", "question here");
    await tick();
    streams[0].push(token("partial"));
    await tick();
    runFrames();
    streams[0].push(new ApiError(502, "LLM backend unavailable"));
    await done;
    expect(last(writes)).toMatchObject({ status: "error", draft: undefined, error: { status: 502 } });
    expect(writes.at(-1)!.persist).toBe(true);
  });

  it("a stream that ends without final is a failure, not a quiet success", async () => {
    const { runner, writes, streams } = setup();
    const done = runner.run("c", "t", "question here");
    await tick();
    streams[0].push(token("x"), "end");
    await done;
    expect(last(writes)).toMatchObject({ status: "error", error: { status: STREAM_INCOMPLETE } });
  });

  it("unmount aborts the stream and writes nothing afterwards", async () => {
    const { runner, writes, streams } = setup();
    const done = runner.run("c", "t", "question here");
    await tick();
    const before = writes.length;
    runner.abortAll();
    expect(streams[0].aborted).toBe(true);
    streams[0].push(token("late"), { type: "final", response: foundFixture });
    await done;
    expect(writes).toHaveLength(before);
    expect(runner.isRunning("t")).toBe(false);
  });

  it("retry aborts the previous stream; only the newest one writes", async () => {
    const { runner, writes, streams, runFrames } = setup();
    const first = runner.run("c", "t", "question here");
    await tick();
    streams[0].push(token("old draft"));
    await tick();

    const second = runner.run("c", "t", "question here");
    await tick();
    expect(streams[0].aborted).toBe(true);
    runFrames();
    expect(writes.some((w) => w.patch.draft === "old draft")).toBe(false);

    streams[0].push({ type: "final", response: foundFixture }); // late event from the old stream: dropped
    streams[1].push(token("new draft"), { type: "final", response: foundFixture });
    await Promise.all([first, second]);
    expect(writes.filter((w) => w.patch.status === "done")).toHaveLength(1);
    expect(writes.filter((w) => w.patch.status === "pending")).toHaveLength(2); // one start per attempt
    expect(runner.isRunning("t")).toBe(false);
  });

  it("different turns stream independently", async () => {
    const { runner, streams } = setup();
    const a = runner.run("c", "a", "question a");
    const b = runner.run("c", "b", "question b");
    await tick();
    expect(runner.isRunning("a") && runner.isRunning("b")).toBe(true);
    streams[0].push({ type: "final", response: foundFixture });
    await a;
    expect(runner.isRunning("b")).toBe(true);
    streams[1].push({ type: "final", response: foundFixture });
    await b;
  });
});

describe("abort(turnId)", () => {
  it("aborts that turn only", async () => {
    const { runner, streams } = setup();
    const a = runner.run("c", "a", "question a");
    const b = runner.run("c", "b", "question b");
    await tick();
    runner.abort("a");
    await a;
    expect(streams[0].aborted).toBe(true);
    expect(streams[1].aborted).toBe(false);
    expect(runner.isRunning("b")).toBe(true);
    runner.abortAll();
    await b;
  });
});
