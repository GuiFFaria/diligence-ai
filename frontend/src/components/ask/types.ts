import type { ApiError } from "@/lib/api/errors";
import type { AskResponse } from "@/lib/api/types";

/**
 * `streaming` is reserved for a future token stream: while streaming,
 * `response.text` grows and `AnswerBody` renders it as it is.
 */
export type TurnStatus = "pending" | "streaming" | "done" | "error";

export interface Turn {
  id: string;
  question: string;
  /** ms since epoch, set when the question is sent. */
  createdAt: number;
  status: TurnStatus;
  response?: AskResponse;
  error?: ApiError;
}
