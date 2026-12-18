import { ApiError, STREAM_INCOMPLETE } from "@/lib/api/errors";
import type { AskStreamEvent } from "@/lib/api/stream-types";
import { applyStreamEvent, failurePatch, startPatch, type TurnPatch } from "./turn-stream";

export type PatchTurn = (
  conversationId: string,
  turnId: string,
  patch: TurnPatch,
  options?: { persist?: boolean },
) => void;

/** Schedules `callback` for the next frame (or soon after) and returns a function that cancels it. */
export type Frame = (callback: () => void) => () => void;

export const animationFrame: Frame = (callback) => {
  if (typeof requestAnimationFrame === "function") {
    const id = requestAnimationFrame(callback);
    return () => cancelAnimationFrame(id);
  }
  const id = setTimeout(callback, 16);
  return () => clearTimeout(id);
};

interface Deps {
  stream: (question: string, signal: AbortSignal) => AsyncIterable<AskStreamEvent>;
  patch: PatchTurn;
  frame?: Frame;
  now?: () => number;
}

/**
 * Runs one answer stream per turn and writes its progress to the turn.
 *
 * - Starting a turn that is already running aborts the old stream first, so a turn never has two.
 * - Tokens are written at most once per frame and never persisted; every other event is written
 *   at once. Anything an aborted or superseded stream still delivers is dropped.
 * - Any failure (an `error` event, a dropped connection, a stream that ends early) leaves the turn
 *   in the error state with no draft.
 */
export function createTurnRunner({ stream, patch, frame = animationFrame, now = Date.now }: Deps) {
  const running = new Map<string, AbortController>();

  async function run(conversationId: string, turnId: string, question: string): Promise<void> {
    running.get(turnId)?.abort();
    const controller = new AbortController();
    running.set(turnId, controller);
    const live = () => running.get(turnId) === controller && !controller.signal.aborted;

    patch(conversationId, turnId, startPatch(now()));

    let draft = "";
    let settled = false;
    let queued: TurnPatch | null = null;
    let cancelFrame: (() => void) | null = null;

    const dropQueued = () => {
      cancelFrame?.();
      cancelFrame = null;
      queued = null;
    };
    const flush = () => {
      const toWrite = queued;
      dropQueued();
      if (toWrite && live()) patch(conversationId, turnId, toWrite, { persist: false });
    };

    try {
      for await (const event of stream(question, controller.signal)) {
        if (!live()) return;
        const step = applyStreamEvent(draft, event);
        draft = step.draft;
        if (event.type === "token") {
          queued = step.patch;
          cancelFrame ??= frame(flush);
        } else {
          // A status change keeps the text before it in order; the final answer makes any unwritten draft moot.
          if (event.type === "final") dropQueued();
          else flush();
          patch(conversationId, turnId, step.patch);
          if (event.type === "final") {
            settled = true;
            break; // `final` is the last event; stop reading so the connection can close
          }
        }
      }
      if (live() && !settled) {
        dropQueued();
        patch(conversationId, turnId, failurePatch(new ApiError(STREAM_INCOMPLETE, "The stream ended without an answer.")));
      }
    } catch (cause) {
      if (!live()) return; // aborted by an unmount or a retry
      dropQueued();
      patch(conversationId, turnId, failurePatch(cause instanceof ApiError ? cause : new ApiError(0, "Unexpected error")));
    } finally {
      dropQueued();
      if (running.get(turnId) === controller) running.delete(turnId);
    }
  }

  return {
    run,
    /** Aborts one turn's stream, for example when its conversation is deleted. */
    abort(turnId: string) {
      running.get(turnId)?.abort();
      running.delete(turnId);
    },
    abortAll() {
      running.forEach((c) => c.abort());
      running.clear();
    },
    isRunning: (turnId: string) => running.has(turnId),
  };
}

export type TurnRunner = ReturnType<typeof createTurnRunner>;
