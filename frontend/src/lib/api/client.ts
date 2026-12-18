import { ApiError } from "./errors";
import { detailOf } from "./http";
import { mockAsk } from "./mock";
import {
  QUESTION_MAX,
  QUESTION_MIN,
  type AskRequest,
  type AskResponse,
} from "./types";

export type ApiMode = "mock" | "live";

/** `NEXT_PUBLIC_API_MODE=live` calls the backend; anything else uses fixtures. */
export const API_MODE: ApiMode =
  process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export function validateQuestion(question: string): string | null {
  const length = question.trim().length;
  if (length < QUESTION_MIN || length > QUESTION_MAX) {
    return `Questions must be between ${QUESTION_MIN} and ${QUESTION_MAX} characters.`;
  }
  return null;
}

async function liveAsk(request: AskRequest, signal?: AbortSignal): Promise<AskResponse> {
  let res: Response;
  try {
    res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiError(0, "Network error");
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, detailOf(body));
  return body as AskResponse;
}

export async function askQuestion(
  request: AskRequest,
  signal?: AbortSignal,
): Promise<AskResponse> {
  const invalid = validateQuestion(request.question);
  if (invalid) throw new ApiError(422, invalid);
  const body = { ...request, question: request.question.trim() };
  return API_MODE === "live" ? liveAsk(body, signal) : mockAsk(body, signal);
}
