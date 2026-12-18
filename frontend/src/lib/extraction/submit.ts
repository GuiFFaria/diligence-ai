import { ApiError } from "@/lib/api/errors";
import type { Extraction, ReviewDecision, ReviewRequest } from "@/lib/api/extraction-types";
import type { QueueAction } from "./queue";
import {
  acceptBlockedReason,
  buildReviewRequest,
  classifyReviewFailure,
  type ReviewFailure,
} from "./review";

export type SubmitResult =
  | { ok: true; result: Extraction }
  | {
      ok: false;
      failure: ReviewFailure;
      /** The server's own message, when it gave one. */
      detail: string;
      /** The fresh copy, when a 409 made us reload it. */
      reloaded: Extraction | null;
    };

interface Deps {
  review: (id: number, request: ReviewRequest) => Promise<Extraction>;
  reload: (id: number) => Promise<Extraction>;
  dispatch: (action: QueueAction) => void;
}

/**
 * Sends one decision and keeps the queue honest about it:
 * - the item counts as decided straight away (optimistic) but is only removed once the server confirms;
 * - any failure rolls the count back;
 * - a 409 reloads the result so the reviewer sees what changed;
 * - nothing is ever retried: a refused decision goes back to the reviewer.
 */
export async function runReview(
  { review, reload, dispatch }: Deps,
  shown: Extraction,
  decision: ReviewDecision,
  note: string,
): Promise<SubmitResult> {
  if (decision === "accept" && acceptBlockedReason(shown)) {
    return { ok: false, failure: "failed-run", detail: "", reloaded: null };
  }

  dispatch({ type: "submit", id: shown.id, decision });
  try {
    const result = await review(shown.id, buildReviewRequest(shown, decision, note));
    dispatch({ type: "confirmed", result });
    return { ok: true, result };
  } catch (cause) {
    const status = cause instanceof ApiError ? cause.status : 0;
    const detail = cause instanceof ApiError ? cause.message : "";
    dispatch({ type: "rollback", id: shown.id });

    let reloaded: Extraction | null = null;
    if (status === 409) {
      try {
        reloaded = await reload(shown.id);
        dispatch({ type: "replace", result: reloaded });
      } catch (reloadError) {
        if (reloadError instanceof ApiError && reloadError.status === 404) {
          dispatch({ type: "drop", id: shown.id });
          return { ok: false, failure: "gone", detail, reloaded: null };
        }
      }
    }
    const failure = classifyReviewFailure({ status, decision, shown, reloaded });
    if (failure === "gone") dispatch({ type: "drop", id: shown.id });
    return { ok: false, failure, detail, reloaded };
  }
}
