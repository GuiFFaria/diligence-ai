"use client";

import { useMemo } from "react";
import type { Citation } from "@/lib/api/types";
import { parseAnswer } from "@/lib/citations";
import { CitationChip } from "./citation-chip";

interface AnswerTextProps {
  text: string;
  citations: Citation[];
  activeIndex?: number;
  /** Shows a caret after the text while more is still arriving. */
  streaming?: boolean;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
}

export function AnswerText({
  text,
  citations,
  activeIndex,
  streaming,
  onOpenCitation,
}: AnswerTextProps) {
  const segments = useMemo(() => parseAnswer(text, citations), [text, citations]);

  return (
    <p className="font-serif text-[1.0625rem] leading-[1.75] text-pretty whitespace-pre-wrap">
      {segments.map((segment, i) =>
        segment.type === "text" ? (
          <span key={i}>{segment.text}</span>
        ) : (
          <span key={i} className="whitespace-nowrap">
            {segment.citations.map((c) => (
              <CitationChip
                key={c.index}
                citation={c}
                active={activeIndex === c.index}
                onOpen={onOpenCitation}
              />
            ))}
          </span>
        ),
      )}
      {streaming ? (
        <span
          aria-hidden
          className="ml-0.5 inline-block h-[1.1em] w-0.5 translate-y-[0.2em] animate-pulse bg-cite"
        />
      ) : null}
    </p>
  );
}
