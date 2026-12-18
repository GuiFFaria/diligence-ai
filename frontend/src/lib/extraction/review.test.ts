import { describe, expect, it } from "vitest";
import type { Extraction } from "@/lib/api/extraction-types";
import {
  acceptBlockedReason,
  buildReviewRequest,
  classifyReviewFailure,
  latestHistory,
  sortQueue,
} from "./review";

const base: Extraction = {
  id: 1,
  document: "ford-10k",
  field: "covenants",
  status: "found",
  review_status: "needs_review",
  review_note: null,
  review_history: [],
  extracted_at: "2026-12-17T19:00:03.397190Z",
  rejected: 0,
  warnings: [],
  items: [],
};
const make = (over: Partial<Extraction>): Extraction => ({ ...base, ...over });
const lowItem = { data: {}, quote: "q", document: "d", section: "s", page: null, confidence: "low" as const, flags: ["short quote"] };

describe("buildReviewRequest", () => {
  it("sends the extracted_at the reviewer was shown, byte for byte", () => {
    const req = buildReviewRequest(base, "accept", "");
    expect(req.extracted_at).toBe("2026-12-17T19:00:03.397190Z");
  });

  it("trims the note and omits it when blank", () => {
    expect(buildReviewRequest(base, "reject", "  bad  ").note).toBe("bad");
    expect("note" in buildReviewRequest(base, "reject", "   ")).toBe(false);
  });
});

describe("acceptBlockedReason", () => {
  it("blocks accepting a failed run, with an explanation", () => {
    expect(acceptBlockedReason(make({ status: "failed" }))).toMatch(/re-run/i);
  });
  it("allows found and not_found results", () => {
    expect(acceptBlockedReason(make({ status: "found" }))).toBeNull();
    expect(acceptBlockedReason(make({ status: "not_found" }))).toBeNull();
  });
});

describe("classifyReviewFailure", () => {
  const stale = make({ extracted_at: "2026-12-18T09:00:00.000001Z" });

  it("calls a 409 stale when the reloaded result has a different extracted_at", () => {
    expect(classifyReviewFailure({ status: 409, decision: "accept", shown: base, reloaded: stale })).toBe("stale");
  });

  it("calls a 409 on a failed run failed-run, even if the reload is unavailable", () => {
    const failed = make({ status: "failed" });
    expect(classifyReviewFailure({ status: 409, decision: "accept", shown: failed, reloaded: null })).toBe("failed-run");
    expect(classifyReviewFailure({ status: 409, decision: "accept", shown: failed, reloaded: failed })).toBe("failed-run");
  });

  it("detects a result that was reviewed elsewhere", () => {
    expect(
      classifyReviewFailure({ status: 409, decision: "reject", shown: base, reloaded: make({ review_status: "accepted" }) }),
    ).toBe("already-reviewed");
  });

  it("falls back to a generic conflict when nothing explains it", () => {
    expect(classifyReviewFailure({ status: 409, decision: "reject", shown: base, reloaded: null })).toBe("conflict");
    expect(classifyReviewFailure({ status: 409, decision: "reject", shown: base, reloaded: base })).toBe("conflict");
  });

  it("maps the other statuses", () => {
    const f = (status: number) => classifyReviewFailure({ status, decision: "accept", shown: base });
    expect(f(404)).toBe("gone");
    expect(f(422)).toBe("invalid");
    expect(f(0)).toBe("unreachable");
    expect(f(502)).toBe("unavailable");
    expect(f(500)).toBe("error");
  });
});

describe("sortQueue", () => {
  const order = ["revenue_concentration", "covenants"];
  it("puts failed runs first, then more low-confidence items, then document and field order", () => {
    const sorted = sortQueue(
      [
        make({ id: 1, document: "b-doc", field: "covenants" }),
        make({ id: 2, document: "a-doc", field: "covenants" }),
        make({ id: 3, document: "z-doc", field: "covenants", items: [lowItem, lowItem] }),
        make({ id: 4, document: "z-doc", field: "revenue_concentration", status: "failed" }),
        make({ id: 5, document: "a-doc", field: "revenue_concentration" }),
      ],
      order,
    );
    expect(sorted.map((i) => i.id)).toEqual([4, 3, 5, 2, 1]);
  });

  it("does not mutate its input", () => {
    const input = [make({ id: 2 }), make({ id: 1 })];
    sortQueue(input);
    expect(input.map((i) => i.id)).toEqual([2, 1]);
  });
});

describe("latestHistory", () => {
  it("returns null for no history and the most recently superseded entry otherwise", () => {
    expect(latestHistory([])).toBeNull();
    const entry = latestHistory([
      { review_status: "accepted", superseded_at: "2026-01-01T00:00:00Z" },
      { review_status: "rejected", superseded_at: "2026-03-01T00:00:00Z" },
    ]);
    expect(entry?.review_status).toBe("rejected");
  });
});
