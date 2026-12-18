import { ApiError } from "./errors";
import {
  conflictFixture,
  errorDetail,
  foundFixture,
  notFoundFixture,
} from "./fixtures";
import type { AskRequest, AskResponse } from "./types";

export const MOCK_DELAY_MS = 3200;

export type MockScenario = "found" | "not-found" | "conflict" | "error" | "drop";

/** Picks a fixture from simple keywords so every state is easy to demo. */
export function pickScenario(question: string): MockScenario {
  const q = question.toLowerCase();
  if (/\b(error|fail|failure|502|down)\b/.test(q)) return "error";
  if (/\b(drop|dropped|disconnect|disconnected|interrupted|cut)\b/.test(q)) return "drop";
  if (/\b(conflict|conflicting|debt|borrowings|loans?)\b/.test(q)) return "conflict";
  if (/\b(missing|unknown|not found|notfound|nothing)\b/.test(q)) return "not-found";
  return "found";
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

export async function mockAsk(
  request: AskRequest,
  signal?: AbortSignal,
  delayMs: number = MOCK_DELAY_MS,
): Promise<AskResponse> {
  await wait(delayMs, signal);
  switch (pickScenario(request.question)) {
    case "error":
    case "drop":
      throw new ApiError(502, errorDetail);
    case "conflict":
      return structuredClone(conflictFixture);
    case "not-found":
      return structuredClone(notFoundFixture);
    default:
      return structuredClone(foundFixture);
  }
}
