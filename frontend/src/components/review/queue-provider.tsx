"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "@/lib/api/errors";
import {
  getExtraction,
  listExtractions,
  listFields,
  reviewExtraction,
} from "@/lib/api/extraction-client";
import type { Extraction, ReviewDecision } from "@/lib/api/extraction-types";
import {
  initialQueue,
  queueCount,
  queueReducer,
  type QueueState,
} from "@/lib/extraction/queue";
import { sortQueue } from "@/lib/extraction/review";
import { runReview, type SubmitResult } from "@/lib/extraction/submit";

interface QueueContextValue {
  state: QueueState;
  /** Sorted queue, including items whose decision is being saved. */
  queue: Extraction[];
  /** Items still awaiting a decision; an item being saved already counts as decided. */
  count: number;
  refresh: () => void;
  submit: (shown: Extraction, decision: ReviewDecision, note: string) => Promise<SubmitResult>;
}

const QueueContext = createContext<QueueContextValue | null>(null);

export function useReviewQueue(): QueueContextValue {
  const value = useContext(QueueContext);
  if (!value) throw new Error("useReviewQueue must be used inside <ReviewQueueProvider>");
  return value;
}

/** Optional variant for components (the sidebar) that render before the provider is mounted. */
export function useQueueCount(): number | null {
  const value = useContext(QueueContext);
  return value && value.state.load === "ready" ? value.count : null;
}

export function ReviewQueueProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(queueReducer, initialQueue);
  const [fieldOrder, setFieldOrder] = useState<string[]>([]);
  const pendingRef = useRef(state.pending);
  useEffect(() => {
    pendingRef.current = state.pending;
  }, [state.pending]);
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    dispatch({ type: "load-start" });
    listExtractions({ reviewStatus: "needs_review" }, ctl.signal).then(
      (items) => {
        if (!ctl.signal.aborted) dispatch({ type: "load-ok", items });
      },
      (cause: unknown) => {
        if (!ctl.signal.aborted)
          dispatch({ type: "load-fail", status: cause instanceof ApiError ? cause.status : 0 });
      },
    );
  }, []);

  useEffect(() => {
    refresh();
    const ctl = new AbortController();
    listFields(ctl.signal).then(
      (fields) => setFieldOrder(fields.map((f) => f.name)),
      () => undefined,
    );
    return () => {
      ctl.abort();
      controller.current?.abort();
    };
  }, [refresh, setFieldOrder]);

  const submit = useCallback<QueueContextValue["submit"]>(async (shown, decision, note) => {
    if (shown.id in pendingRef.current) {
      return { ok: false, failure: "error", detail: "A decision is already being saved.", reloaded: null };
    }
    return runReview({ review: reviewExtraction, reload: getExtraction, dispatch }, shown, decision, note);
  }, []);

  const queue = useMemo(() => sortQueue(state.items, fieldOrder), [state.items, fieldOrder]);
  const value = useMemo<QueueContextValue>(
    () => ({ state, queue, count: queueCount(state), refresh, submit }),
    [state, queue, refresh, submit],
  );

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
}
