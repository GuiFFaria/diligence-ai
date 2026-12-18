import { describe, expect, it } from "vitest";
import { ApiError, INTERRUPTED } from "@/lib/api/errors";
import { conflictFixture, foundFixture, notFoundFixture } from "@/lib/api/fixtures";
import type { AskStreamEvent } from "@/lib/api/stream-types";
import { deserialize, mergeStored, serialize, type StoreState } from "./conversations";
import { applyStreamEvent, failurePatch, restoreTurn, startPatch } from "./turn-stream";
import type { Turn } from "./types";

const token = (text: string): AskStreamEvent => ({ type: "token", text });

/** Plays events against a turn the way the runner does. */
function play(events: AskStreamEvent[], from: Turn): Turn {
  let turn = from;
  let draft = "";
  for (const event of events) {
    const step = applyStreamEvent(draft, event);
    draft = step.draft;
    turn = { ...turn, ...step.patch };
  }
  return turn;
}

const base: Turn = { id: "t", question: "q", createdAt: 1, status: "pending" };

describe("turn state machine", () => {
  it("pending -> streaming on the first token, and the draft grows", () => {
    const first = play([{ type: "status", stage: "answering" }], base);
    expect(first).toMatchObject({ status: "pending", stage: "answering" });
    const mid = play([token("Hello "), token("world")], first);
    expect(mid).toMatchObject({ status: "streaming", draft: "Hello world", stage: "answering" });
    expect(mid.response).toBeUndefined();
  });

  it("streaming -> done: final replaces the draft and brings the only citations", () => {
    const turn = play(
      [{ type: "status", stage: "answering" }, token("Draft text [1]"), { type: "final", response: foundFixture }],
      base,
    );
    expect(turn.status).toBe("done");
    expect(turn.draft).toBeUndefined();
    expect(turn.stage).toBeUndefined();
    expect(turn.response).toBe(foundFixture);
    expect(turn.withdrewDraft).toBeUndefined();
  });

  it("never derives citations, warnings or conflicts from the draft", () => {
    const draft = "Debt is $40m [1][2] and conflicts with the deck.";
    const midStream = play([token(draft)], base);
    expect(midStream.response).toBeUndefined();
    // After final, the response is exactly the server's, whatever markers the draft had.
    const done = play([token(draft), { type: "final", response: notFoundFixture }], base);
    expect(done.response?.citations).toEqual([]);
    expect(done.response?.conflicts).toEqual([]);
    expect(done.response?.warnings).toEqual([]);
    const withConflict = play([token("plain"), { type: "final", response: conflictFixture }], base);
    expect(withConflict.response?.conflicts).toHaveLength(1);
  });

  it("a draft corrected to not-found is remembered, so the screen can say so", () => {
    const turn = play([token("Confident draft."), { type: "final", response: notFoundFixture }], base);
    expect(turn).toMatchObject({ status: "done", withdrewDraft: true });
    expect(turn.response?.found).toBe(false);
  });

  it("a not-found answer with no draft needs no note", () => {
    const turn = play([{ type: "final", response: notFoundFixture }], base);
    expect(turn.withdrewDraft).toBeUndefined();
  });

  it("failure discards the draft and the stage", () => {
    const streaming = play([{ type: "status", stage: "answering" }, token("partial")], base);
    const failed = { ...streaming, ...failurePatch(new ApiError(502, "LLM backend unavailable")) };
    expect(failed).toMatchObject({ status: "error", error: { status: 502 } });
    expect(failed.draft).toBeUndefined();
    expect(failed.stage).toBeUndefined();
    expect(failed.response).toBeUndefined();
  });

  it("a retry clears everything from the earlier attempt", () => {
    const failed: Turn = { ...base, status: "error", error: new ApiError(502, "x"), draft: "old", withdrewDraft: true };
    const restarted = { ...failed, ...startPatch(99) };
    expect(restarted).toMatchObject({ status: "pending", createdAt: 99 });
    expect(restarted.error).toBeUndefined();
    expect(restarted.draft).toBeUndefined();
    expect(restarted.withdrewDraft).toBeUndefined();
  });
});

describe("restoring turns after a reload", () => {
  it("a turn that was streaming comes back as an interrupted error without its draft", () => {
    const stuck: Turn = { ...base, status: "streaming", draft: "half an answer", stage: "answering" };
    const restored = restoreTurn(stuck);
    expect(restored.status).toBe("error");
    expect(restored.error).toMatchObject({ status: INTERRUPTED });
    expect(restored.draft).toBeUndefined();
    expect(restored.stage).toBeUndefined();
  });

  it("a pending turn is interrupted too; a finished one is left alone", () => {
    expect(restoreTurn({ ...base, status: "pending" }).status).toBe("error");
    const done: Turn = { ...base, status: "done", response: foundFixture };
    expect(restoreTurn(done)).toEqual(done);
  });

  it("never writes a draft to storage, and reading storage never yields a streaming turn", () => {
    const state: StoreState = {
      activeId: "c",
      conversations: [
        {
          id: "c",
          title: "t",
          createdAt: 1,
          updatedAt: 1,
          turns: [{ ...base, status: "streaming", draft: "SECRET-DRAFT", stage: "answering" }],
        },
      ],
    };
    const raw = serialize(state);
    expect(raw).not.toContain("SECRET-DRAFT");
    expect(raw).not.toContain("answering");
    const back = deserialize(raw);
    const turn = back.conversations[0].turns[0];
    expect(turn.status).toBe("error");
    expect(turn.error).toMatchObject({ status: INTERRUPTED });
    // Even a hand-edited store that still holds a draft cannot bring it back.
    const tampered = deserialize(
      JSON.stringify({ activeId: "c", conversations: [{ id: "c", title: "t", createdAt: 1, updatedAt: 1, turns: [{ ...base, status: "streaming", draft: "X" }] }] }),
    );
    expect(tampered.conversations[0].turns[0].draft).toBeUndefined();
  });

  it("keeps the 'withdrew draft' note on a finished turn", () => {
    const state: StoreState = {
      activeId: "c",
      conversations: [
        { id: "c", title: "t", createdAt: 1, updatedAt: 1, turns: [{ ...base, status: "done", response: notFoundFixture, withdrewDraft: true }] },
      ],
    };
    expect(deserialize(serialize(state)).conversations[0].turns[0].withdrewDraft).toBe(true);
  });
});

describe("saved copy from another tab", () => {
  const conv = (turns: Turn[]): StoreState => ({
    activeId: "c",
    conversations: [{ id: "c", title: "t", createdAt: 1, updatedAt: 1, turns }],
  });

  it("keeps a turn this tab is still streaming instead of reading it back as interrupted", () => {
    const local = conv([{ ...base, status: "streaming", draft: "live" }]);
    const incoming = deserialize(serialize(local)); // the other tab only has it as unfinished
    expect(incoming.conversations[0].turns[0].status).toBe("error");
    const merged = mergeStored(local, incoming);
    expect(merged.conversations[0].turns[0]).toMatchObject({ status: "streaming", draft: "live" });
  });

  it("takes everything else from the other tab", () => {
    const local = conv([{ ...base, status: "done", response: foundFixture }]);
    const incoming = conv([{ ...base, status: "done", response: foundFixture }, { ...base, id: "u", status: "done", response: foundFixture }]);
    expect(mergeStored(local, incoming)).toBe(incoming);
  });
});
