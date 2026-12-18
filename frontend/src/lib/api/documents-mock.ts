import { ApiError } from "./errors";
import { allocateId, setStoredDocuments, settleDocuments, storedDocuments } from "./documents-store";
import { dropMockExtractionsFor } from "./extraction-mock";
import type { DocumentInfo } from "./extraction-types";
import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_BYTES, extensionOf } from "@/lib/documents/validate";

/** How long a mock document stays `processing`. */
export const MOCK_PROCESSING_MS = 6500;
const MOCK_FAIL_MS = 4000;

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const stem = (name: string) => name.replace(/\.[^.]+$/, "").toLowerCase();
const clone = (info: DocumentInfo): DocumentInfo => ({ ...info });

export async function mockGetDocument(id: number, signal?: AbortSignal): Promise<DocumentInfo> {
  await sleep(150, signal);
  settleDocuments(Date.now());
  const found = storedDocuments().find((d) => d.info.id === id);
  if (!found) throw new ApiError(404, "Document not found");
  return clone(found.info);
}

/**
 * Mirrors `POST /documents`, including its refusals:
 * - not .pdf/.htm/.html: 415. Over 30 MB: 413. Empty: 400.
 * - a name containing "502": 502, as if the backend were down.
 * - the same name and size as a document uploaded here: 409 "same content"; the same name with another
 *   size (or an existing seeded document): 409 "same name, different content".
 * - a failed document with the same name is replaced.
 * - a name containing "fail" ends `failed` after a few seconds; any other ends `ready`.
 */
export async function mockUploadDocument(
  file: { name: string; size: number },
  options: { onProgress?: (percent: number | null) => void; signal?: AbortSignal } = {},
): Promise<DocumentInfo> {
  const { onProgress, signal } = options;
  // A real upload spends time on the wire first: bigger files take a little longer.
  const steps = 8;
  const total = Math.min(2400, 900 + Math.round(file.size / 20_000));
  for (let i = 1; i <= steps; i++) {
    await sleep(total / steps, signal);
    onProgress?.(Math.round((i / steps) * 100));
  }
  await sleep(200, signal);

  if (/502/.test(file.name)) throw new ApiError(502, "Backend unavailable");
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(extensionOf(file.name))) {
    throw new ApiError(415, "Unsupported file type: only PDF and HTML are accepted");
  }
  if (file.size === 0) throw new ApiError(400, "The uploaded file is empty");
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "File exceeds the 30 MB upload limit");

  settleDocuments(Date.now());
  const docs = storedDocuments();
  const clash = docs.find((d) => d.info.status !== "failed" && stem(d.info.name) === stem(file.name));
  if (clash) {
    const sameContent = clash.size !== null && clash.size === file.size;
    throw new ApiError(
      409,
      sameContent
        ? `This file is already in the data room as document ${clash.info.id} (${clash.info.name}).`
        : `A different document named ${clash.info.name} is already in the data room (document ${clash.info.id}). Rename the file or delete the existing document first.`,
    );
  }

  const fails = /fail/i.test(file.name);
  const kind = extensionOf(file.name).slice(1);
  const info: DocumentInfo = {
    id: allocateId(),
    name: file.name,
    kind,
    status: "processing",
    error: null,
    ingested_at: new Date().toISOString(),
    chunks: 0,
  };
  const now = Date.now();
  setStoredDocuments([
    {
      info,
      size: file.size,
      settle: fails
        ? {
            at: now + MOCK_FAIL_MS,
            outcome: "failed",
            chunks: 0,
            error: "No text could be read from this file. It may be a scanned PDF without a text layer.",
          }
        : { at: now + MOCK_PROCESSING_MS, outcome: "ready", chunks: 24 + (file.size % 180), error: null },
    },
    // A failed document with the same name is replaced by the new upload.
    ...docs.filter((d) => !(d.info.status === "failed" && d.info.name === file.name)),
  ]);
  return clone(info);
}

/** Mirrors `DELETE /documents/{id}`: 404 when missing, 409 while processing. */
export async function mockDeleteDocument(id: number, signal?: AbortSignal): Promise<void> {
  await sleep(450, signal);
  settleDocuments(Date.now());
  const docs = storedDocuments();
  const found = docs.find((d) => d.info.id === id);
  if (!found) throw new ApiError(404, "Document not found");
  if (found.info.status === "processing") {
    throw new ApiError(409, "Document is still being processed");
  }
  setStoredDocuments(docs.filter((d) => d.info.id !== id));
  // Extractions and review items of that document disappear with it, as on the server.
  dropMockExtractionsFor(found.info.name);
}
