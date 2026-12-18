import { describe, expect, it } from "vitest";
import type { Extraction } from "@/lib/api/extraction-types";
import { fieldBody, isPending } from "./view";

const item = { data: {}, quote: "q", document: "d", section: "s", page: null, confidence: "high" as const, flags: [] };
const make = (over: Partial<Extraction>): Extraction => ({
  id: 1, document: "d", field: "covenants", status: "found", review_status: "accepted",
  review_note: null, review_history: [], extracted_at: "t", rejected: 0, warnings: [], items: [item], ...over,
});

describe("fieldBody", () => {
  it("shows items for accepted, auto-accepted and pending results", () => {
    for (const review_status of ["accepted", "auto_accepted", "needs_review"] as const) {
      expect(fieldBody(make({ review_status }))).toBe("items");
    }
  });

  it("hides the items of a rejected result", () => {
    expect(fieldBody(make({ review_status: "rejected" }))).toBe("rejected");
  });

  it("keeps a failed run as failed, even after it was rejected", () => {
    expect(fieldBody(make({ status: "failed", items: [], review_status: "needs_review" }))).toBe("failed");
    expect(fieldBody(make({ status: "failed", items: [], review_status: "rejected" }))).toBe("failed");
  });

  it("reports not found calmly, and a missing result as missing", () => {
    expect(fieldBody(make({ status: "not_found", items: [], review_status: "auto_accepted" }))).toBe("not_found");
    expect(fieldBody(make({ items: [] }))).toBe("not_found");
    expect(fieldBody(undefined)).toBe("missing");
  });
});

describe("isPending", () => {
  it("is true only while a result needs review", () => {
    expect(isPending(make({ review_status: "needs_review" }))).toBe(true);
    expect(isPending(make({ review_status: "accepted" }))).toBe(false);
  });
});
