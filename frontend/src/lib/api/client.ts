import { ApiError } from "./errors";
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

/** Pulls a readable message out of a FastAPI error body (`detail` is a string or a list). */
function detailOf(body: unknown): string {
  if (typeof body !== "object" || body === null || !("detail" in body)) return "";
  const { detail } = body as { detail: unknown };
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === "object" && d && "msg" in d ? String(d.msg) : ""))
      .filter(Boolean)
      .join("; ");
  }
  return "";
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
