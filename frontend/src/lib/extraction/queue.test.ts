import { describe, expect, it } from "vitest";
import type { Extraction } from "@/lib/api/extraction-types";
import { initialQueue, queueCount, queueReducer, type QueueState } from "./queue";

const make = (id: number, over: Partial<Extraction> = {}): Extraction => ({
  id,
  document: "d",
  field: "covenants",
  status: "found",
  review_status: "needs_review",
  review_note: null,
  review_history: [],
  extracted_at: "2026-12-17T19:00:00Z",
  rejected: 0,
  warnings: [],
  items: [],
  ...over,
});

const loaded = (ids: number[]): QueueState =>
  queueReducer(initialQueue, { type: "load-ok", items: ids.map((i) => make(i)) });

describe("queueReducer", () => {
  it("loads only results that still need review", () => {
    const state = queueReducer(initialQueue, {
      type: "load-ok",
      items: [make(1), make(2, { review_status: "accepted" })],
    });
    expect(state.items.map((i) => i.id)).toEqual([1]);
    expect(queueCount(state)).toBe(1);
  });

  it("counts an item being saved as already decided, but keeps it listed", () => {
    const state = queueReducer(loaded([1, 2, 3]), { type: "submit", id: 2, decision: "accept" });
    expect(queueCount(state)).toBe(2);
    expect(state.items).toHaveLength(3);
  });

  it("removes the item only once the server confirms", () => {
    const submitted = queueReducer(loaded([1, 2]), { type: "submit", id: 1, decision: "reject" });
    const done = queueReducer(submitted, { type: "confirmed", result: make(1, { review_status: "rejected" }) });
    expect(done.items.map((i) => i.id)).toEqual([2]);
    expect(done.pending).toEqual({});
    expect(queueCount(done)).toBe(1);
  });

  it("rolls back the count and keeps the item when the decision fails", () => {
    const submitted = queueReducer(loaded([1, 2]), { type: "submit", id: 1, decision: "accept" });
    const back = queueReducer(submitted, { type: "rollback", id: 1 });
    expect(queueCount(back)).toBe(2);
    expect(back.items.map((i) => i.id)).toEqual([1, 2]);
  });

  it("replaces a re-extracted result in place and drops one that no longer needs review", () => {
    const state = loaded([1, 2]);
    const fresh = make(1, { extracted_at: "2026-12-18T00:00:00Z" });
    expect(queueReducer(state, { type: "replace", result: fresh }).items[0].extracted_at).toBe(
      "2026-12-18T00:00:00Z",
    );
    const gone = queueReducer(state, { type: "replace", result: make(1, { review_status: "accepted" }) });
    expect(gone.items.map((i) => i.id)).toEqual([2]);
  });

  it("a failed refresh keeps what was already loaded", () => {
    const after = queueReducer(loaded([1]), { type: "load-fail", status: 0 });
    expect(after.load).toBe("ready");
    expect(after.items).toHaveLength(1);
    expect(queueReducer(initialQueue, { type: "load-fail", status: 0 }).load).toBe("error");
  });

  it("does not let an older refresh bring back a result that was just decided", () => {
    const refreshing = queueReducer(loaded([1, 2]), { type: "load-start" });
    const submitted = queueReducer(refreshing, { type: "submit", id: 1, decision: "accept" });
    const confirmed = queueReducer(submitted, {
      type: "confirmed",
      result: make(1, { review_status: "accepted" }),
    });
    // The response was computed before the decision was committed, so it still lists item 1.
    const late = queueReducer(confirmed, { type: "load-ok", items: [make(1), make(2)] });
    expect(late.items.map((i) => i.id)).toEqual([2]);
    // A refresh that starts afterwards is authoritative again.
    const next = queueReducer(late, { type: "load-start" });
    expect(queueReducer(next, { type: "load-ok", items: [make(1), make(2)] }).items).toHaveLength(2);
  });

  it("remembers the status of a failed first load", () => {
    expect(queueReducer(initialQueue, { type: "load-fail", status: 500 }).loadError).toBe(500);
  });

  it("also keeps a result that was reviewed elsewhere out of an older refresh", () => {
    const refreshing = queueReducer(loaded([1, 2]), { type: "load-start" });
    const replaced = queueReducer(refreshing, { type: "replace", result: make(1, { review_status: "accepted" }) });
    expect(queueReducer(replaced, { type: "load-ok", items: [make(1), make(2)] }).items.map((i) => i.id)).toEqual([2]);
  });
});
