import { describe, expect, it } from "vitest";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import { settledAnnouncements, sortDocuments } from "./order";

const doc = (id: number, status: DocumentInfo["status"], ingested_at: string, over: Partial<DocumentInfo> = {}): DocumentInfo => ({
  id,
  name: `doc-${id}`,
  kind: "pdf",
  status,
  error: null,
  ingested_at,
  chunks: 0,
  ...over,
});

describe("sortDocuments", () => {
  it("puts processing first, then failed, then ready, newest first within each", () => {
    const sorted = sortDocuments([
      doc(1, "ready", "2026-12-10T09:00:00Z"),
      doc(2, "ready", "2026-12-12T09:00:00Z"),
      doc(3, "failed", "2026-12-11T09:00:00Z"),
      doc(4, "processing", "2026-12-01T09:00:00Z"),
      doc(5, "processing", "2026-12-02T09:00:00Z"),
    ]);
    expect(sorted.map((d) => d.id)).toEqual([5, 4, 3, 2, 1]);
  });

  it("breaks ties by id, newest id first, and does not mutate the input", () => {
    const input = [doc(1, "ready", "2026-12-10T09:00:00Z"), doc(2, "ready", "2026-12-10T09:00:00Z")];
    expect(sortDocuments(input).map((d) => d.id)).toEqual([2, 1]);
    expect(input.map((d) => d.id)).toEqual([1, 2]);
  });

  it("does not throw on an unparseable timestamp", () => {
    const sorted = sortDocuments([doc(1, "ready", "nonsense"), doc(2, "ready", "2026-12-10T09:00:00Z")]);
    expect(sorted).toHaveLength(2);
  });
});

describe("settledAnnouncements", () => {
  it("announces documents that finished processing, once", () => {
    const before = [doc(1, "processing", "x"), doc(2, "processing", "x"), doc(3, "ready", "x")];
    const after = [
      doc(1, "ready", "x", { name: "a.pdf", chunks: 12 }),
      doc(2, "failed", "x", { name: "b.pdf", error: "No text layer" }),
      doc(3, "ready", "x"),
    ];
    expect(settledAnnouncements(before, after)).toEqual([
      "a.pdf is ready, 12 passages indexed.",
      "b.pdf failed to process. No text layer",
    ]);
    expect(settledAnnouncements(after, after)).toEqual([]);
  });

  it("ignores documents that were not being watched", () => {
    expect(settledAnnouncements([], [doc(9, "ready", "x")])).toEqual([]);
  });
});
