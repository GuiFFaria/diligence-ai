"use client";

import { useSyncExternalStore } from "react";
import {
  EMPTY_STATE,
  MAX_CONVERSATIONS,
  STORAGE_KEY,
  deserialize,
  mergeStored,
  serialize,
  titleFrom,
  type Conversation,
  type StoreState,
} from "./conversations";
import type { Turn } from "./types";

/**
 * Conversations live in this tab's memory and mirror to localStorage, so a
 * reload brings back the last conversation and a History list of older ones.
 * (No backend persistence exists yet.)
 */
let state: StoreState | null = null;
const listeners = new Set<() => void>();

function read(): StoreState {
  if (state === null) {
    try {
      state = deserialize(localStorage.getItem(STORAGE_KEY));
    } catch {
      state = EMPTY_STATE;
    }
  }
  return state;
}

function commit(next: StoreState, persist = true) {
  state = next;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, serialize(next));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      state = mergeStored(read(), deserialize(e.newValue));
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useConversationStore(): StoreState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_STATE);
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Starts a blank conversation (saved once its first question is asked). */
export function startNewConversation() {
  commit({ ...read(), activeId: null });
}

export function openConversation(id: string) {
  const s = read();
  if (s.conversations.some((c) => c.id === id)) commit({ ...s, activeId: id });
}

export function deleteConversation(id: string) {
  const s = read();
  commit({
    conversations: s.conversations.filter((c) => c.id !== id),
    activeId: s.activeId === id ? null : s.activeId,
  });
}

/** Adds a turn to the active conversation, creating it on the first question. */
export function appendTurn(turn: Turn): string {
  const s = read();
  const now = Date.now();
  const active = s.conversations.find((c) => c.id === s.activeId);
  if (active) {
    commit({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === active.id ? { ...c, updatedAt: now, turns: [...c.turns, turn] } : c,
      ),
    });
    return active.id;
  }
  const created: Conversation = {
    id: newId(),
    title: titleFrom(turn.question),
    createdAt: now,
    updatedAt: now,
    turns: [turn],
  };
  commit({
    conversations: [created, ...s.conversations].slice(0, MAX_CONVERSATIONS),
    activeId: created.id,
  });
  return created.id;
}

/**
 * Updates one turn. `persist: false` skips the localStorage write: used for every streamed token, which
 * would otherwise re-serialise all conversations dozens of times a second (and a draft is never stored).
 */
export function patchTurn(
  conversationId: string,
  turnId: string,
  patch: Partial<Turn>,
  { persist = true }: { persist?: boolean } = {},
) {
  const s = read();
  commit({
    ...s,
    conversations: s.conversations.map((c) =>
      c.id === conversationId
        ? {
            ...c,
            updatedAt: Date.now(),
            turns: c.turns.map((t) => (t.id === turnId ? { ...t, ...patch } : t)),
          }
        : c,
    ),
  }, persist);
}
