import { API_MODE } from "./client";
import { requestJson } from "./http";
import {
  mockDocuments,
  mockExtraction,
  mockExtractions,
  mockFields,
  mockReview,
} from "./extraction-mock";
import type {
  DocumentInfo,
  Extraction,
  FieldInfo,
  ReviewRequest,
  ReviewStatus,
} from "./extraction-types";

const live = API_MODE === "live";

export function listDocuments(signal?: AbortSignal): Promise<DocumentInfo[]> {
  return live ? requestJson("/api/documents", {}, signal) : mockDocuments(signal);
}

export function listFields(signal?: AbortSignal): Promise<FieldInfo[]> {
  return live ? requestJson("/api/extraction-fields", {}, signal) : mockFields(signal);
}

export interface ExtractionFilter {
  document?: string;
  reviewStatus?: ReviewStatus;
}

export function listExtractions(
  filter: ExtractionFilter = {},
  signal?: AbortSignal,
): Promise<Extraction[]> {
  if (!live) return mockExtractions(filter, signal);
  const query = new URLSearchParams();
  if (filter.document) query.set("document", filter.document);
  if (filter.reviewStatus) query.set("review_status", filter.reviewStatus);
  const qs = query.toString();
  return requestJson(`/api/extractions${qs ? `?${qs}` : ""}`, {}, signal);
}

export function getExtraction(id: number, signal?: AbortSignal): Promise<Extraction> {
  return live ? requestJson(`/api/extractions/${id}`, {}, signal) : mockExtraction(id, signal);
}

/** Sends a decision. Never retried here: a 409 means the reviewer must look again. */
export function reviewExtraction(
  id: number,
  request: ReviewRequest,
  signal?: AbortSignal,
): Promise<Extraction> {
  return live
    ? requestJson(
        `/api/extractions/${id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        },
        signal,
      )
    : mockReview(id, request, signal);
}
