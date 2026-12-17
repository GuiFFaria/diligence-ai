"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { askQuestion } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import {
  appendTurn,
  deleteConversation,
  newId,
  openConversation,
  patchTurn,
  startNewConversation,
  useConversationStore,
} from "./conversation-store";
import type { Turn } from "./types";

/** Runs one request per turn and keeps the conversations in the persistent store. */
export function useAsk() {
  const { conversations, activeId } = useConversationStore();
  const controllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    const active = controllers.current;
    return () => active.forEach((c) => c.abort());
  }, []);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );
  const turns = useMemo(() => active?.turns ?? [], [active]);

  const run = useCallback(async (conversationId: string, turnId: string, question: string) => {
    const controller = new AbortController();
    controllers.current.set(turnId, controller);
    try {
      const response = await askQuestion({ question }, controller.signal);
      patchTurn(conversationId, turnId, { status: "done", response, error: undefined });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      const error = cause instanceof ApiError ? cause : new ApiError(0, "Unexpected error");
      patchTurn(conversationId, turnId, { status: "error", error });
    } finally {
      controllers.current.delete(turnId);
    }
  }, []);

  const ask = useCallback(
    (question: string) => {
      const turn: Turn = {
        id: newId(),
        question,
        status: "pending",
        createdAt: Date.now(),
      };
      const conversationId = appendTurn(turn);
      void run(conversationId, turn.id, question);
    },
    [run],
  );

  const retry = useCallback(
    (turnId: string) => {
      if (!active) return;
      const turn = active.turns.find((t) => t.id === turnId);
      if (!turn) return;
      patchTurn(active.id, turnId, {
        status: "pending",
        response: undefined,
        error: undefined,
        createdAt: Date.now(),
      });
      void run(active.id, turnId, turn.question);
    },
    [active, run],
  );

  const busy = turns.some((t) => t.status === "pending" || t.status === "streaming");
  return {
    turns,
    conversations,
    activeId: active?.id ?? null,
    ask,
    retry,
    busy,
    newConversation: startNewConversation,
    openConversation,
    deleteConversation,
  };
}
