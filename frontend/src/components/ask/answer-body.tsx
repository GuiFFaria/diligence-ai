"use client";

import type { AskResponse, Citation } from "@/lib/api/types";
import { AnswerText } from "./answer-text";
import { ConflictCard } from "./conflict-card";
import { SourcesList } from "./sources-list";
import { NotFoundState } from "./turn-states";
import { WarningBanner } from "./warning-banner";

interface AnswerBodyProps {
  response: AskResponse;
  /** True while text is still arriving (reserved for streaming). */
  streaming?: boolean;
  activeIndex?: number;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
}

/** Everything that renders from a response. Pure of request state, so streaming can feed it partial text. */
export function AnswerBody({
  response,
  streaming,
  activeIndex,
  onOpenCitation,
}: AnswerBodyProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="empty:hidden">
        <WarningBanner warnings={response.warnings} />
      </div>
      {response.found ? (
        <AnswerText
          text={response.text}
          citations={response.citations}
          activeIndex={activeIndex}
          streaming={streaming}
          onOpenCitation={onOpenCitation}
        />
      ) : (
        <NotFoundState text={response.text} />
      )}
      {response.conflicts.length > 0 ? (
        <div className="space-y-3">
          {response.conflicts.map((c) => (
            <ConflictCard key={c.fact} conflict={c} onOpen={onOpenCitation} />
          ))}
        </div>
      ) : null}
      <SourcesList
        citations={response.citations}
        activeIndex={activeIndex}
        onOpen={onOpenCitation}
      />
    </div>
  );
}
