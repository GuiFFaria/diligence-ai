import type { Citation } from "@/lib/api/types";

export type AnswerSegment =
  | { type: "text"; text: string }
  /** One or more adjacent markers, e.g. `[2][3]`, in order of appearance. */
  | { type: "cites"; citations: Citation[] };

const MARKER = /\[(\d+)\]/g;

/**
 * Splits answer text into plain text and citation groups.
 * Markers with no matching citation stay as literal text. Safe on partial
 * text (e.g. a half-streamed `[1`), which is just text until it completes.
 */
export function parseAnswer(text: string, citations: Citation[]): AnswerSegment[] {
  const byIndex = new Map(citations.map((c) => [c.index, c]));
  const segments: AnswerSegment[] = [];
  let buffer = "";
  let group: Citation[] = [];
  let cursor = 0;

  const flushText = () => {
    if (buffer) segments.push({ type: "text", text: buffer });
    buffer = "";
  };
  const flushGroup = () => {
    if (group.length) segments.push({ type: "cites", citations: group });
    group = [];
  };

  for (const match of text.matchAll(MARKER)) {
    const start = match.index;
    const citation = byIndex.get(Number(match[1]));
    const gap = text.slice(cursor, start);
    cursor = start + match[0].length;

    if (!citation) {
      flushGroup();
      buffer += gap + match[0];
      continue;
    }
    if (gap) {
      flushGroup();
      buffer += gap;
    }
    flushText();
    group.push(citation);
  }
  flushGroup();
  buffer += text.slice(cursor);
  flushText();
  return segments;
}
