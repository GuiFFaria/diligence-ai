import { INTERRUPTED, ApiError } from "@/lib/api/errors";
import type { AskStreamEvent } from "@/lib/api/stream-types";
import type { Turn } from "./types";

/** Fields a stream rewrites on a turn. */
export type TurnPatch = Partial<Turn>;

/** A turn (re)starting: everything from an earlier attempt is cleared. */
export function startPatch(now: number): TurnPatch {
  return {
    status: "pending",
    stage: undefined,
    draft: undefined,
    response: undefined,
    withdrewDraft: undefined,
    error: undefined,
    createdAt: now,
  };
}

/**
 * Folds one stream event into the draft text and the turn fields to change.
 * `response` is set from `final` alone: nothing the draft contains can become a citation,
 * a warning or a conflict.
 */
export function applyStreamEvent(
  draft: string,
  event: AskStreamEvent,
): { draft: string; patch: TurnPatch } {
  switch (event.type) {
    case "status":
      return { draft, patch: { stage: event.stage } };
    case "token": {
      const next = draft + event.text;
      return { draft: next, patch: { status: "streaming", draft: next } };
    }
    case "final":
      return {
        draft: "",
        patch: {
          status: "done",
          stage: undefined,
          draft: undefined,
          error: undefined,
          response: event.response,
          // A draft was shown and the verified answer is "not found": say so instead of swapping silently.
          withdrewDraft: !event.response.found && draft.trim().length > 0 ? true : undefined,
        },
      };
  }
}

/** The turn after a stream failed. The partial draft is dropped so it can never pass for an answer. */
export function failurePatch(error: ApiError): TurnPatch {
  return { status: "error", stage: undefined, draft: undefined, response: undefined, withdrewDraft: undefined, error };
}

/** A draft and a pipeline stage only make sense while a stream runs: they are never stored. */
export function withoutLiveFields<T extends Partial<Turn>>(turn: T): Omit<T, "draft" | "stage"> {
  const copy = { ...turn };
  delete copy.draft;
  delete copy.stage;
  return copy;
}

/**
 * A turn read back from storage. One that was still running when the page closed has no answer to
 * show: it becomes an interrupted error (with the usual retry) and keeps neither draft nor stage.
 */
export function restoreTurn(turn: Turn): Turn {
  const rest = withoutLiveFields(turn);
  if (rest.status === "pending" || rest.status === "streaming") {
    return { ...rest, status: "error", error: new ApiError(INTERRUPTED, "Interrupted") };
  }
  return rest;
}
