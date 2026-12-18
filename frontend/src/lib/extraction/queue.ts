import type { Extraction, ReviewDecision } from "@/lib/api/extraction-types";

export type QueueLoad = "idle" | "loading" | "ready" | "error";

export interface QueueState {
  load: QueueLoad;
  /** HTTP status of the last failed load (0 when unreachable), or null. */
  loadError: number | null;
  /** Ids decided or dropped since the latest load began: an older response must not bring them back. */
  settled: Record<number, true>;
  /** Results with `review_status === "needs_review"`, unsorted. */
  items: Extraction[];
  /** Decisions sent but not yet confirmed by the server, by extraction id. */
  pending: Record<number, ReviewDecision>;
}

export type QueueAction =
  | { type: "load-start" }
  | { type: "load-ok"; items: Extraction[] }
  | { type: "load-fail"; status: number }
  | { type: "submit"; id: number; decision: ReviewDecision }
  /** The server confirmed the decision. */
  | { type: "confirmed"; result: Extraction }
  /** The server refused or could not be reached: put the item back. */
  | { type: "rollback"; id: number }
  /** A fresher copy of a result (after a 409). Drops it if it no longer needs review. */
  | { type: "replace"; result: Extraction }
  | { type: "drop"; id: number };

export const initialQueue: QueueState = {
  load: "idle",
  loadError: null,
  settled: {},
  items: [],
  pending: {},
};

function without(pending: QueueState["pending"], id: number): QueueState["pending"] {
  const { [id]: _removed, ...rest } = pending;
  void _removed;
  return rest;
}

export function queueReducer(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case "load-start":
      return { ...state, settled: {}, load: state.load === "ready" ? "ready" : "loading" };
    case "load-ok":
      return {
        ...state,
        load: "ready",
        loadError: null,
        items: action.items.filter((i) => i.review_status === "needs_review" && !(i.id in state.settled)),
        // Keep in-flight decisions that still point at a loaded item.
        pending: Object.fromEntries(
          Object.entries(state.pending).filter(([id]) => action.items.some((i) => i.id === Number(id))),
        ),
      };
    case "load-fail":
      return {
        ...state,
        load: state.load === "ready" ? "ready" : "error",
        loadError: action.status,
      };
    case "submit":
      return { ...state, pending: { ...state.pending, [action.id]: action.decision } };
    case "confirmed":
    case "replace": {
      const { result } = action;
      const pending = action.type === "confirmed" ? without(state.pending, result.id) : state.pending;
      const keep = result.review_status === "needs_review";
      const settled: QueueState["settled"] =
        action.type === "confirmed" && !keep ? { ...state.settled, [result.id]: true } : state.settled;
      const exists = state.items.some((i) => i.id === result.id);
      const items = keep
        ? exists
          ? state.items.map((i) => (i.id === result.id ? result : i))
          : [...state.items, result]
        : state.items.filter((i) => i.id !== result.id);
      return { ...state, items, settled, pending: keep ? pending : without(pending, result.id) };
    }
    case "rollback":
      return { ...state, pending: without(state.pending, action.id) };
    case "drop":
      return {
        ...state,
        items: state.items.filter((i) => i.id !== action.id),
        settled: { ...state.settled, [action.id]: true },
        pending: without(state.pending, action.id),
      };
  }
}

/** Items still awaiting a decision: an item being saved already counts as decided (optimistic). */
export function queueCount(state: QueueState): number {
  return state.items.filter((i) => !(i.id in state.pending)).length;
}
