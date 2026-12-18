import type {
  Extraction,
  ExtractedItem,
  ReviewDecision,
  ReviewHistoryEntry,
  ReviewRequest,
} from "@/lib/api/extraction-types";
import { NOTE_MAX } from "@/lib/api/extraction-types";

export function lowConfidenceCount(item: Pick<Extraction, "items">): number {
  return item.items.filter((i: ExtractedItem) => i.confidence === "low").length;
}

/** A failed run has no usable result, so the backend refuses to accept it. */
export function acceptBlockedReason(result: Pick<Extraction, "status">): string | null {
  return result.status === "failed"
    ? "This run failed, so there is nothing to accept. Reject it, then re-run the extraction."
    : null;
}

export function noteError(note: string): string | null {
  return note.length > NOTE_MAX ? `Notes can be at most ${NOTE_MAX} characters.` : null;
}

/** The request body. `extracted_at` is the value the reviewer was shown, untouched. */
export function buildReviewRequest(
  shown: Pick<Extraction, "extracted_at">,
  decision: ReviewDecision,
  note: string,
): ReviewRequest {
  const trimmed = note.trim();
  return {
    decision,
    ...(trimmed ? { note: trimmed } : {}),
    extracted_at: shown.extracted_at,
  };
}

export type ReviewFailure =
  | "stale"
  | "failed-run"
  | "already-reviewed"
  | "gone"
  | "invalid"
  | "unreachable"
  | "unavailable"
  | "conflict"
  | "error";

interface FailureInput {
  status: number;
  decision: ReviewDecision;
  /** The result the reviewer was looking at. */
  shown: Pick<Extraction, "extracted_at" | "status">;
  /** The result as the server has it now, when it could be reloaded after a 409. */
  reloaded?: Pick<Extraction, "extracted_at" | "status" | "review_status"> | null;
}

/**
 * Names why a review did not go through. A 409 has two causes (re-extracted
 * meanwhile, or accepting a failed run); the reloaded result tells them apart
 * without matching on message text.
 */
export function classifyReviewFailure({ status, decision, shown, reloaded }: FailureInput): ReviewFailure {
  if (status === 404) return "gone";
  if (status === 422) return "invalid";
  if (status === 0) return "unreachable";
  if (status === 502 || status === 503 || status === 504) return "unavailable";
  if (status === 409) {
    if (decision === "accept" && shown.status === "failed") return "failed-run";
    if (!reloaded) return "conflict";
    if (reloaded.extracted_at !== shown.extracted_at) return "stale";
    if (reloaded.review_status !== "needs_review") return "already-reviewed";
    if (decision === "accept" && reloaded.status === "failed") return "failed-run";
    return "conflict";
  }
  return "error";
}

export function failureMessage(kind: ReviewFailure, serverDetail = ""): { title: string; hint: string } {
  switch (kind) {
    case "stale":
      return {
        title: "This result was re-extracted since you opened it",
        hint: "Your decision was not saved. The latest version is loaded below. Look it over, then decide again.",
      };
    case "failed-run":
      return {
        title: "A failed run cannot be accepted",
        hint: "Reject it to clear it from the queue, then re-run the extraction.",
      };
    case "already-reviewed":
      return {
        title: "This result was already reviewed",
        hint: "Someone else decided it while you had it open. Your decision was not saved.",
      };
    case "gone":
      return {
        title: "This result no longer exists",
        hint: "Its document may have been removed. It has been dropped from the queue.",
      };
    case "invalid":
      return {
        title: "That decision can't be sent",
        hint: serverDetail || `Check the note: it can be at most ${NOTE_MAX} characters.`,
      };
    case "unreachable":
      return {
        title: "Can't reach the server",
        hint: "Your decision was not saved. Check that the API is running, then try again.",
      };
    case "unavailable":
      return {
        title: "The server is unavailable",
        hint: "Your decision was not saved. Try again in a moment.",
      };
    case "conflict":
      return {
        title: "The server could not take that decision",
        hint: serverDetail || "It was not saved. Reload the result and look again.",
      };
    default:
      return {
        title: "Something went wrong",
        hint: serverDetail || "Your decision was not saved. Try again.",
      };
  }
}

/**
 * Review queue order: failed runs first (they need action), then the results
 * with the most low-confidence items, then by document and the field order.
 */
export function sortQueue(items: readonly Extraction[], fieldOrder: readonly string[] = []): Extraction[] {
  const rank = (name: string) => {
    const i = fieldOrder.indexOf(name);
    return i === -1 ? fieldOrder.length : i;
  };
  return [...items].sort(
    (a, b) =>
      Number(b.status === "failed") - Number(a.status === "failed") ||
      lowConfidenceCount(b) - lowConfidenceCount(a) ||
      a.document.localeCompare(b.document) ||
      rank(a.field) - rank(b.field) ||
      a.id - b.id,
  );
}

/** Most recent superseded decision, for the "previous review" note. */
export function latestHistory(history: readonly ReviewHistoryEntry[]): ReviewHistoryEntry | null {
  if (!history.length) return null;
  const time = (e: ReviewHistoryEntry) => Date.parse(e.superseded_at ?? "") || 0;
  return history.reduce((latest, e) => (time(e) >= time(latest) ? e : latest));
}
