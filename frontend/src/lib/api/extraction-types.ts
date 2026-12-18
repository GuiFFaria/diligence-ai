/** Types for the backend documents and extraction endpoints. Keep in sync with the API. */

export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentInfo {
  id: number;
  name: string;
  kind: string;
  status: DocumentStatus;
  /** Why ingestion failed, when `status` is `failed`. */
  error: string | null;
  ingested_at: string;
  chunks: number;
}

export interface FieldInfo {
  name: string;
  label: string;
}

export type ExtractionStatus = "found" | "not_found" | "failed";
export type ReviewStatus = "needs_review" | "auto_accepted" | "accepted" | "rejected";
export type Confidence = "high" | "low";
export type ReviewDecision = "accept" | "reject";

export interface ExtractedItem {
  /** Field-specific keys. Treat as open: keys may be missing or unknown. */
  data: Record<string, unknown>;
  quote: string;
  document: string;
  section: string;
  page: number | null;
  confidence: Confidence;
  flags: string[];
}

/** A review decision that a later re-extraction superseded. Loosely typed on the wire. */
export interface ReviewHistoryEntry {
  review_status?: string;
  review_note?: string | null;
  extracted_at?: string;
  superseded_at?: string;
}

export interface Extraction {
  id: number;
  document: string;
  field: string;
  status: ExtractionStatus;
  review_status: ReviewStatus;
  review_note: string | null;
  review_history: ReviewHistoryEntry[];
  /**
   * Opaque ISO timestamp. Send it back verbatim with a review: re-formatting it
   * (for example through `Date`) loses microseconds and the backend answers 409.
   */
  extracted_at: string;
  /** Model-proposed items dropped because their quote could not be verified. */
  rejected: number;
  warnings: string[];
  items: ExtractedItem[];
}

export interface ReviewRequest {
  decision: ReviewDecision;
  note?: string;
  extracted_at: string;
}

export const NOTE_MAX = 1000;
