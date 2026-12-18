import { API_MODE } from "./client";
import {
  mockDeleteDocument,
  mockGetDocument,
  mockUploadDocument,
} from "./documents-mock";
import { requestJson } from "./http";
import type { DocumentInfo } from "./extraction-types";
import { postFile } from "./upload-xhr";

export { listDocuments } from "./extraction-client";

const live = API_MODE === "live";

export function getDocument(id: number, signal?: AbortSignal): Promise<DocumentInfo> {
  return live ? requestJson(`/api/documents/${id}`, {}, signal) : mockGetDocument(id, signal);
}

/**
 * Uploads one file. Resolves with the new document (`status: "processing"`); rejects with an
 * `ApiError` whose status is the server's (415, 413, 400, 409, 422, 502) or 0 for a network failure.
 */
export function uploadDocument(
  file: File,
  options: { onProgress?: (percent: number | null) => void; signal?: AbortSignal } = {},
): Promise<DocumentInfo> {
  return live ? postFile<DocumentInfo>("/api/documents", file, options) : mockUploadDocument(file, options);
}

/** Removes a document, its chunks, its extractions and its stored file. 409 while it is processing. */
export async function deleteDocument(id: number, signal?: AbortSignal): Promise<void> {
  if (!live) return mockDeleteDocument(id, signal);
  await requestJson<null>(`/api/documents/${id}`, { method: "DELETE" }, signal);
}
