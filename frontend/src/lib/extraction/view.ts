import type { Extraction } from "@/lib/api/extraction-types";

/** What the Extraction page shows for a field's result. */
export type FieldBody = "missing" | "failed" | "rejected" | "not_found" | "items";

/**
 * Only validated information is shown: rejected items are hidden. A failed
 * run keeps its "needs re-run" message even after it was rejected, because
 * nothing was ever extracted.
 */
export function fieldBody(result: Extraction | undefined): FieldBody {
  if (!result) return "missing";
  if (result.status === "failed") return "failed";
  if (result.review_status === "rejected") return "rejected";
  if (result.status === "not_found" || result.items.length === 0) return "not_found";
  return "items";
}

/** Items from a result nobody has accepted yet carry a "not yet validated" note. */
export function isPending(result: Pick<Extraction, "review_status">): boolean {
  return result.review_status === "needs_review";
}
