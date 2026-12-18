import { describe, expect, it } from "vitest";
import type { DocumentInfo } from "@/lib/api/extraction-types";
import { initialRoom, isProcessing, roomReducer, type RoomAction, type RoomState, type UploadItem } from "./room";

const doc = (id: number, over: Partial<DocumentInfo> = {}): DocumentInfo => ({
  id,
  name: `doc-${id}.pdf`,
  kind: "pdf",
  status: "processing",
  error: null,
  ingested_at: "2026-12-18T10:00:00Z",
  chunks: 0,
  ...over,
});
const upload = (id: string, over: Partial<UploadItem> = {}): UploadItem => ({
  id,
  name: `${id}.pdf`,
  size: 100,
  state: "uploading",
  progress: 0,
  ...over,
});
const run = (actions: RoomAction[], from: RoomState = { ...initialRoom, load: "ready" }) =>
  actions.reduce(roomReducer, from);

describe("per-file independence of a multi-upload", () => {
  it("one rejected file leaves the others uploading and accepted", () => {
    const state = run([
      { type: "upload-add", items: [upload("a"), upload("b"), upload("c")] },
      { type: "upload-rejected", id: "b", message: "Same content as document 3.", retryable: false },
      { type: "upload-progress", id: "a", progress: 60 },
      { type: "upload-accepted", id: "c", document: doc(10, { name: "c.pdf" }) },
    ]);
    expect(state.uploads.map((u) => [u.id, u.state, u.progress])).toEqual([
      ["a", "uploading", 60],
      ["b", "rejected", null],
    ]);
    expect(state.documents.map((d) => d.id)).toEqual([10]);
    expect(state.uploads.find((u) => u.id === "b")?.message).toBe("Same content as document 3.");
  });

  it("restarting a rejected file clears its message and touches nothing else", () => {
    const state = run([
      { type: "upload-add", items: [upload("a"), upload("b")] },
      { type: "upload-rejected", id: "a", message: "Network", retryable: true },
      { type: "upload-restart", id: "a" },
    ]);
    expect(state.uploads.find((u) => u.id === "a")).toMatchObject({ state: "uploading", progress: 0, message: undefined });
    expect(state.uploads.find((u) => u.id === "b")?.state).toBe("uploading");
  });

  it("dismissing a refused row removes only that row", () => {
    const state = run([
      { type: "upload-add", items: [upload("a"), upload("b")] },
      { type: "upload-dismiss", id: "a" },
    ]);
    expect(state.uploads.map((u) => u.id)).toEqual(["b"]);
  });
});

describe("replacing a failed document", () => {
  it("an accepted upload replaces the failed document of the same name", () => {
    const failed = doc(5, { name: "scan.pdf", status: "failed", error: "No text" });
    const other = doc(6, { name: "other.pdf", status: "failed" });
    const state = run(
      [
        { type: "upload-add", items: [upload("x", { name: "scan.pdf" })] },
        { type: "upload-accepted", id: "x", document: doc(9, { name: "scan.pdf" }) },
      ],
      { ...initialRoom, load: "ready", documents: [failed, other] },
    );
    expect(state.documents.map((d) => d.id).sort()).toEqual([6, 9]);
  });

  it("never drops a ready document that merely has the same name", () => {
    const ready = doc(1, { name: "a.pdf", status: "ready" });
    const state = run(
      [{ type: "upload-accepted", id: "x", document: doc(2, { name: "a.pdf" }) }],
      { ...initialRoom, load: "ready", documents: [ready] },
    );
    expect(state.documents).toHaveLength(2);
  });
});

describe("a stale list", () => {
  it("does not undo an upload that was accepted while the list was loading", () => {
    const before = run([]);
    const requestedAt = before.version;
    const afterUpload = roomReducer(before, { type: "upload-accepted", id: "x", document: doc(9) });
    const stale = roomReducer(afterUpload, { type: "load-ok", documents: [], version: requestedAt });
    expect(stale.documents.map((d) => d.id)).toEqual([9]);
  });

  it("does not bring back a document deleted while the list was loading", () => {
    const start = run([], { ...initialRoom, load: "ready", documents: [doc(1)] });
    const requestedAt = start.version;
    const deleted = roomReducer(start, { type: "document-removed", id: 1 });
    const stale = roomReducer(deleted, { type: "load-ok", documents: [doc(1)], version: requestedAt });
    expect(stale.documents).toEqual([]);
  });

  it("applies a current list", () => {
    const state = roomReducer(initialRoom, { type: "load-ok", documents: [doc(1)], version: 0 });
    expect(state).toMatchObject({ load: "ready", documents: [{ id: 1 }] });
  });
});

describe("loading", () => {
  it("shows an error only when nothing has loaded yet", () => {
    expect(roomReducer(initialRoom, { type: "load-fail", status: 502, version: 0 })).toMatchObject({
      load: "error",
      loadStatus: 502,
    });
    const loaded = run([], { ...initialRoom, load: "ready", documents: [doc(1)] });
    expect(roomReducer(loaded, { type: "load-fail", status: 0, version: 0 }).load).toBe("ready");
  });

  it("reports whether anything is still processing", () => {
    expect(isProcessing([doc(1, { status: "ready" })])).toBe(false);
    expect(isProcessing([doc(1, { status: "ready" }), doc(2)])).toBe(true);
  });
});
