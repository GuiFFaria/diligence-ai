"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { askStream } from "@/lib/api/ask-stream";
import {
  appendTurn,
  deleteConversation,
  newId,
  openConversation,
  patchTurn,
  startNewConversation,
  useConversationStore,
} from "./conversation-store";
import { createTurnRunner } from "./turn-runner";
import type { Turn } from "./types";

/** Starts answer streams (one per turn) and keeps the conversations in the persistent store. */
export function useAsk() {
  const { conversations, activeId } = useConversationStore();
  const runner = useRef<ReturnType<typeof createTurnRunner> | null>(null);
  if (runner.current === null) {
    runner.current = createTurnRunner({
      stream: (question, signal) => askStream({ question }, signal),
      patch: patchTurn,
    });
  }

  // Leaving the screen aborts every stream, which also stops the server generating.
  useEffect(() => {
    const active = runner.current;
    return () => active?.abortAll();
  }, []);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );
  const turns = useMemo(() => active?.turns ?? [], [active]);

  const ask = useCallback((question: string) => {
    const turn: Turn = {
      id: newId(),
      question,
      status: "pending",
      createdAt: Date.now(),
    };
    const conversationId = appendTurn(turn);
    void runner.current?.run(conversationId, turn.id, question);
  }, []);

  const retry = useCallback(
    (turnId: string) => {
      if (!active) return;
      const turn = active.turns.find((t) => t.id === turnId);
      if (turn) void runner.current?.run(active.id, turnId, turn.question);
    },
    [active],
  );

  const removeConversation = useCallback(
    (id: string) => {
      // A stream with no conversation left to show it must not keep the server generating.
      conversations.find((c) => c.id === id)?.turns.forEach((t) => runner.current?.abort(t.id));
      deleteConversation(id);
    },
    [conversations],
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
    deleteConversation: removeConversation,
  };
}
