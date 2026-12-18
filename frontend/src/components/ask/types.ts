import type { ApiError } from "@/lib/api/errors";
import type { StreamStage } from "@/lib/api/stream-types";
import type { AskResponse } from "@/lib/api/types";

/**
 * - `pending`: sent, no text yet (`stage` says what the pipeline is doing).
 * - `streaming`: text is arriving. It is an unverified `draft`; `response` is still empty.
 * - `done`: `response` is the authoritative answer from the server's `final` event.
 * - `error`: failed or interrupted; any draft was discarded.
 *
 * Citations, sources, warnings and conflicts come from `response` only, never from `draft`.
 */
export type TurnStatus = "pending" | "streaming" | "done" | "error";

export interface Turn {
  id: string;
  question: string;
  /** ms since epoch, set when the question is sent. */
  createdAt: number;
  status: TurnStatus;
  /** Latest pipeline stage while the turn is running. Not persisted. */
  stage?: StreamStage;
  /** Text streamed so far, unverified. Only while `status` is `streaming`. Not persisted. */
  draft?: string;
  response?: AskResponse;
  /** The answer turned out to be "not found" after a draft had been shown. */
  withdrewDraft?: boolean;
  error?: ApiError;
}
