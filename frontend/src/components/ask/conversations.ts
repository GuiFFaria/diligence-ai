import { ApiError } from "@/lib/api/errors";
import { restoreTurn, withoutLiveFields } from "./turn-stream";
import type { Turn } from "./types";

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  turns: Turn[];
}

export interface StoreState {
  conversations: Conversation[];
  /** Conversation on screen; null means a new, unsaved one. */
  activeId: string | null;
}

export const EMPTY_STATE: StoreState = { conversations: [], activeId: null };
export const MAX_CONVERSATIONS = 50;
export const STORAGE_KEY = "diligence-ai:conversations:v1";

interface StoredTurn extends Omit<Turn, "error"> {
  error?: { status: number; message: string };
}
interface StoredState {
  activeId: string | null;
  conversations: (Omit<Conversation, "turns"> & { turns: StoredTurn[] })[];
}

export function serialize(state: StoreState): string {
  const stored: StoredState = {
    activeId: state.activeId,
    conversations: state.conversations.map((c) => ({
      ...c,
      // A draft and a pipeline stage are live-only: never written to storage.
      turns: c.turns.map(({ error, ...turn }) => ({
        ...withoutLiveFields(turn),
        ...(error ? { error: { status: error.status, message: error.message } } : {}),
      })),
    })),
  };
  return JSON.stringify(stored);
}

/**
 * Reads saved state. Anything malformed yields an empty state, and turns that
 * were still running when the page closed come back as interrupted errors.
 */
export function deserialize(raw: string | null): StoreState {
  if (!raw) return EMPTY_STATE;
  try {
    const data = JSON.parse(raw) as StoredState;
    if (!Array.isArray(data.conversations)) return EMPTY_STATE;
    const conversations = data.conversations.map((c) => ({
      ...c,
      turns: c.turns.map(({ error, ...turn }): Turn =>
        restoreTurn(error ? { ...turn, error: new ApiError(error.status, error.message) } : turn),
      ),
    }));
    const activeId = conversations.some((c) => c.id === data.activeId)
      ? data.activeId
      : null;
    return { conversations, activeId };
  } catch {
    return EMPTY_STATE;
  }
}

/**
 * Applies a copy saved by another tab without disturbing turns this tab is still running: the
 * saved copy knows them only as unfinished, so it would read them back as interrupted.
 */
export function mergeStored(local: StoreState, incoming: StoreState): StoreState {
  const running = new Map<string, Turn>();
  for (const c of local.conversations) {
    for (const t of c.turns) if (t.status === "pending" || t.status === "streaming") running.set(t.id, t);
  }
  if (running.size === 0) return incoming;
  return {
    ...incoming,
    conversations: incoming.conversations.map((c) => ({
      ...c,
      turns: c.turns.map((t) => running.get(t.id) ?? t),
    })),
  };
}

export function titleFrom(question: string): string {
  const flat = question.replace(/\s+/g, " ").trim();
  return flat.length > 60 ? `${flat.slice(0, 57)}…` : flat;
}
