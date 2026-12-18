import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Extraction } from "@/lib/api/extraction-types";
import { initialQueue, queueCount, queueReducer, type QueueAction, type QueueState } from "./queue";
import { runReview } from "./submit";

const make = (id: number, over: Partial<Extraction> = {}): Extraction => ({
  id,
  document: "d",
  field: "covenants",
  status: "found",
  review_status: "needs_review",
  review_note: null,
  review_history: [],
  extracted_at: "2026-12-17T19:00:00.123456Z",
  rejected: 0,
  warnings: [],
  items: [],
  ...over,
});

/** Runs `runReview` against a real reducer and records the queue count after every action. */
function harness(ids: number[]) {
  let state: QueueState = queueReducer(initialQueue, { type: "load-ok", items: ids.map((i) => make(i)) });
  const counts: number[] = [queueCount(state)];
  const dispatch = (action: QueueAction) => {
    state = queueReducer(state, action);
    counts.push(queueCount(state));
  };
  return { dispatch, counts, get state() { return state; } };
}

describe("runReview", () => {
  it("sends the extracted_at it was shown and removes the item only after the server confirms", async () => {
    const h = harness([1, 2]);
    const shown = make(1);
    const review = vi.fn(async () => make(1, { review_status: "accepted" }));
    const out = await runReview({ review, reload: vi.fn(), dispatch: h.dispatch }, shown, "accept", " ok ");

    expect(review).toHaveBeenCalledWith(1, {
      decision: "accept",
      note: "ok",
      extracted_at: "2026-12-17T19:00:00.123456Z",
    });
    expect(out.ok).toBe(true);
    expect(h.state.items.map((i) => i.id)).toEqual([2]);
    expect(h.counts).toEqual([2, 1, 1]);
  });

  it("keeps the item listed while the request is in flight", async () => {
    const h = harness([1, 2]);
    let release: (e: Extraction) => void = () => undefined;
    const review = () => new Promise<Extraction>((resolve) => (release = resolve));
    const pending = runReview({ review, reload: vi.fn(), dispatch: h.dispatch }, make(1), "reject", "");
    expect(h.state.items).toHaveLength(2);
    expect(queueCount(h.state)).toBe(1);
    release(make(1, { review_status: "rejected" }));
    await pending;
    expect(h.state.items).toHaveLength(1);
  });

  it("on a stale 409: rolls back, reloads the result, reports stale and never retries", async () => {
    const h = harness([1, 2]);
    const fresh = make(1, { extracted_at: "2026-12-18T08:00:00.000001Z" });
    const review = vi.fn(async () => {
      throw new ApiError(409, "Result changed since you loaded it; reload and review again");
    });
    const reload = vi.fn(async () => fresh);
    const out = await runReview({ review, reload, dispatch: h.dispatch }, make(1), "accept", "");

    expect(review).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith(1);
    expect(out).toMatchObject({ ok: false, failure: "stale", reloaded: fresh });
    expect(queueCount(h.state)).toBe(2);
    expect(h.state.items.find((i) => i.id === 1)?.extracted_at).toBe(fresh.extracted_at);
  });

  it("never sends an accept for a failed run, and does not touch the queue", async () => {
    const h = harness([1]);
    const review = vi.fn();
    const out = await runReview(
      { review, reload: vi.fn(), dispatch: h.dispatch },
      make(1, { status: "failed" }),
      "accept",
      "",
    );
    expect(review).not.toHaveBeenCalled();
    expect(out).toMatchObject({ ok: false, failure: "failed-run" });
    expect(h.counts).toEqual([1]);
  });

  it("allows rejecting a failed run", async () => {
    const h = harness([1]);
    const review = vi.fn(async () => make(1, { status: "failed", review_status: "rejected" }));
    const out = await runReview({ review, reload: vi.fn(), dispatch: h.dispatch }, make(1, { status: "failed" }), "reject", "");
    expect(out.ok).toBe(true);
    expect(h.state.items).toHaveLength(0);
  });

  it("reports a 409 that nothing explains as a generic conflict and keeps the item", async () => {
    const h = harness([1]);
    const failed = make(1, { status: "failed" });
    const out = await runReview(
      { review: async () => { throw new ApiError(409, "A failed extraction cannot be accepted; re-run it"); }, reload: async () => failed, dispatch: h.dispatch },
      failed,
      "reject", // the result is unchanged and still needs review, so there is no better explanation
      "",
    );
    expect(out).toMatchObject({ ok: false, failure: "conflict" });
    expect(queueCount(h.state)).toBe(1);
  });

  it("rolls back on a network error without reloading", async () => {
    const h = harness([1]);
    const reload = vi.fn();
    const out = await runReview(
      { review: async () => { throw new ApiError(0, "Network error"); }, reload, dispatch: h.dispatch },
      make(1),
      "accept",
      "",
    );
    expect(out).toMatchObject({ ok: false, failure: "unreachable" });
    expect(reload).not.toHaveBeenCalled();
    expect(queueCount(h.state)).toBe(1);
  });

  it("drops a result that was deleted meanwhile (404 on review or on reload)", async () => {
    const a = harness([1, 2]);
    const gone = await runReview(
      { review: async () => { throw new ApiError(404, "Extraction not found"); }, reload: vi.fn(), dispatch: a.dispatch },
      make(1),
      "accept",
      "",
    );
    expect(gone).toMatchObject({ ok: false, failure: "gone" });
    expect(a.state.items.map((i) => i.id)).toEqual([2]);

    const b = harness([1, 2]);
    const gone2 = await runReview(
      {
        review: async () => { throw new ApiError(409, "x"); },
        reload: async () => { throw new ApiError(404, "Extraction not found"); },
        dispatch: b.dispatch,
      },
      make(1),
      "accept",
      "",
    );
    expect(gone2).toMatchObject({ ok: false, failure: "gone" });
    expect(b.state.items.map((i) => i.id)).toEqual([2]);
  });

  it("detects a result someone else already reviewed", async () => {
    const h = harness([1, 2]);
    const out = await runReview(
      {
        review: async () => { throw new ApiError(409, "x"); },
        reload: async () => make(1, { review_status: "accepted" }),
        dispatch: h.dispatch,
      },
      make(1),
      "reject",
      "",
    );
    expect(out).toMatchObject({ ok: false, failure: "already-reviewed" });
    expect(h.state.items.map((i) => i.id)).toEqual([2]);
  });
});
