"use client";

import { useMemo } from "react";
import type { Citation } from "@/lib/api/types";
import { parseAnswer } from "@/lib/citations";
import { CitationChip } from "./citation-chip";

interface AnswerTextProps {
  text: string;
  citations: Citation[];
  activeIndex?: number;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
}

export function AnswerText({
  text,
  citations,
  activeIndex,
  onOpenCitation,
}: AnswerTextProps) {
  const segments = useMemo(() => parseAnswer(text, citations), [text, citations]);

  return (
    <p className="font-serif text-base leading-[1.8] text-pretty whitespace-pre-wrap">
      {segments.map((segment, i) =>
        segment.type === "text" ? (
          <span key={i}>{segment.text}</span>
        ) : (
          <span key={i}>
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
    </p>
  );
}
