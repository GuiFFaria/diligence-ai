import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDocumentsMock } from "./documents-store";
import {
  MOCK_PROCESSING_MS,
  mockDeleteDocument,
  mockGetDocument,
  mockUploadDocument,
} from "./documents-mock";
import { ApiError } from "./errors";
import { mockDocuments, mockExtractions, resetMock } from "./extraction-mock";

beforeEach(() => {
  vi.useFakeTimers();
  resetMock();
  resetDocumentsMock();
});
afterEach(() => vi.useRealTimers());

/** Runs a mock call to completion under fake timers. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  const outcome = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await vi.advanceTimersByTimeAsync(5_000);
  const result = await outcome;
  if ("error" in result) throw result.error;
  return result.value;
}

const file = (name: string, size = 50_000) => ({ name, size });
const statusOf = async (promise: Promise<unknown>) => {
  try {
    await settle(promise);
    return 0;
  } catch (e) {
    return e instanceof ApiError ? e.status : -1;
  }
};

describe("mock upload", () => {
  it("accepts a file as processing, then it becomes ready with passages", async () => {
    const doc = await settle(mockUploadDocument(file("Q3 report.pdf")));
    expect(doc).toMatchObject({ name: "Q3 report.pdf", kind: "pdf", status: "processing", chunks: 0, error: null });

    expect((await settle(mockGetDocument(doc.id))).status).toBe("processing");
    await vi.advanceTimersByTimeAsync(MOCK_PROCESSING_MS);
    const ready = await settle(mockGetDocument(doc.id));
    expect(ready.status).toBe("ready");
    expect(ready.chunks).toBeGreaterThan(0);
  });

  it("a file named like 'fail' ends failed with a reason", async () => {
    const doc = await settle(mockUploadDocument(file("scan-fail.pdf")));
    await vi.advanceTimersByTimeAsync(MOCK_PROCESSING_MS);
    const done = await settle(mockGetDocument(doc.id));
    expect(done).toMatchObject({ status: "failed", chunks: 0 });
    expect(done.error).toMatch(/No text could be read/);
  });

  it("reports progress up to 100", async () => {
    const seen: (number | null)[] = [];
    await settle(mockUploadDocument(file("a.pdf"), { onProgress: (p) => seen.push(p) }));
    expect(seen.at(-1)).toBe(100);
    expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(seen);
  });

  it.each([
    ["notes.txt", 100, 415],
    ["empty.pdf", 0, 400],
    ["huge.pdf", 31 * 1024 * 1024, 413],
    ["down-502.pdf", 100, 502],
  ])("refuses %s with %i bytes as %i", async (name, size, status) => {
    expect(await statusOf(mockUploadDocument(file(name, size)))).toBe(status);
  });

  it("409 names the existing document and tells same content from same name", async () => {
    const first = await settle(mockUploadDocument(file("memo.pdf", 1234)));
    await expect(settle(mockUploadDocument(file("memo.pdf", 1234)))).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining(`document ${first.id}`),
    });
    await expect(settle(mockUploadDocument(file("memo.pdf", 9999)))).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/different document named memo\.pdf/),
    });
    // The seeded 10-K has no known size, so the same name is "different content".
    await expect(settle(mockUploadDocument(file("ford-10k.htm")))).rejects.toMatchObject({ status: 409 });
  });

  it("re-uploading replaces a failed document", async () => {
    const first = await settle(mockUploadDocument(file("scan-fail.pdf")));
    await vi.advanceTimersByTimeAsync(MOCK_PROCESSING_MS);
    await settle(mockGetDocument(first.id)); // settles as failed
    const second = await settle(mockUploadDocument(file("scan-fail.pdf")));
    const all = await settle(mockDocuments());
    expect(all.filter((d) => d.name === "scan-fail.pdf").map((d) => d.id)).toEqual([second.id]);
  });

  it("an uploaded ready document appears where the Extraction screen picks documents", async () => {
    const doc = await settle(mockUploadDocument(file("memo.pdf")));
    await vi.advanceTimersByTimeAsync(MOCK_PROCESSING_MS);
    const listed = (await settle(mockDocuments())).find((d) => d.id === doc.id);
    expect(listed?.status).toBe("ready");
  });
});

describe("mock delete", () => {
  it("answers 409 while processing and 404 for unknown ids", async () => {
    expect(await statusOf(mockDeleteDocument(5))).toBe(409); // seeded processing document
    expect(await statusOf(mockDeleteDocument(999))).toBe(404);
  });

  it("removes the document and its extractions", async () => {
    expect((await settle(mockExtractions({ document: "ford-10k" }))).length).toBeGreaterThan(0);
    await settle(mockDeleteDocument(1));
    expect((await settle(mockDocuments())).some((d) => d.id === 1)).toBe(false);
    expect(await settle(mockExtractions({ document: "ford-10k" }))).toEqual([]);
    expect(await statusOf(mockDeleteDocument(1))).toBe(404);
  });
});
