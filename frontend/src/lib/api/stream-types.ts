import type { AskResponse } from "./types";

/** Pipeline stages the backend reports, in order. `checking_conflicts` only shows after the last token. */
export const STAGES = ["retrieving", "screening", "answering", "checking_conflicts"] as const;
export type StreamStage = (typeof STAGES)[number];

/**
 * What a consumer of `POST /ask/stream` sees. `token` text is an unverified draft: only `final`
 * carries the answer, its citations, warnings and conflicts.
 */
export type AskStreamEvent =
  | { type: "status"; stage: StreamStage }
  | { type: "token"; text: string }
  | { type: "final"; response: AskResponse };

export const isStage = (value: unknown): value is StreamStage =>
  typeof value === "string" && (STAGES as readonly string[]).includes(value);

const isArray = Array.isArray;

/** Minimal shape check of a `final` payload; the contract is the same JSON as `POST /ask`. */
export function isAskResponse(value: unknown): value is AskResponse {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.text === "string" &&
    typeof v.found === "boolean" &&
    isArray(v.citations) &&
    isArray(v.warnings) &&
    isArray(v.conflicts)
  );
}
