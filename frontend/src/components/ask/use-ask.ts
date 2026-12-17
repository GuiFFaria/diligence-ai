"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askQuestion } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { Turn } from "./types";

/** Holds the conversation in client state and runs one request per turn. */
export function useAsk() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const controllers = useRef(new Map<string, AbortController>());
  const counter = useRef(0);

  useEffect(() => {
    const active = controllers.current;
    return () => active.forEach((c) => c.abort());
  }, []);

  const patch = useCallback((id: string, next: Partial<Turn>) => {
    setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...next } : t)));
  }, []);

  const run = useCallback(
    async (id: string, question: string) => {
      const controller = new AbortController();
      controllers.current.set(id, controller);
      try {
        const response = await askQuestion({ question }, controller.signal);
        patch(id, { status: "done", response, error: undefined });
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        const error = cause instanceof ApiError ? cause : new ApiError(0, "Unexpected error");
        patch(id, { status: "error", error });
      } finally {
        controllers.current.delete(id);
      }
    },
    [patch],
  );

  const ask = useCallback(
    (question: string) => {
      const id = `turn-${++counter.current}`;
      setTurns((all) => [...all, { id, question, status: "pending", createdAt: Date.now() }]);
      void run(id, question);
    },
    [run],
  );

  const retry = useCallback(
    (id: string) => {
      const turn = turns.find((t) => t.id === id);
      if (!turn) return;
      patch(id, {
        status: "pending",
        response: undefined,
        error: undefined,
        createdAt: Date.now(),
      });
      void run(id, turn.question);
    },
    [turns, patch, run],
  );

  const busy = turns.some((t) => t.status === "pending" || t.status === "streaming");
  return { turns, ask, retry, busy };
}
