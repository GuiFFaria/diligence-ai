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
  /** Wide layout: sources expand in place instead of opening a drawer. */
  expandActive?: boolean;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
}

/**
 * Everything that renders from a response. Pure of request state, so streaming
 * can feed it partial text. Below `xl` it is one column (warnings, answer,
 * conflicts, sources); at `xl` the answer and conflicts sit left and the
 * warnings and sources form a right rail. The wrappers use `display: contents`
 * below `xl` so `order` can interleave their children.
 */
export function AnswerBody({
  response,
  streaming,
  activeIndex,
  expandActive,
  onOpenCitation,
}: AnswerBodyProps) {
  return (
    <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start xl:gap-8">
      <div className="contents xl:flex xl:flex-col xl:gap-5">
        <div className="order-2 xl:order-none">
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
        </div>
        {response.conflicts.length > 0 ? (
          <div className="order-3 space-y-3 xl:order-none">
            {response.conflicts.map((c) => (
              <ConflictCard key={c.fact} conflict={c} onOpen={onOpenCitation} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="contents xl:flex xl:flex-col xl:gap-5">
        <div className="order-1 empty:hidden xl:order-none">
          <WarningBanner warnings={response.warnings} />
        </div>
        <div className="order-4 empty:hidden xl:order-none">
          <SourcesList
            citations={response.citations}
            activeIndex={activeIndex}
            expandActive={expandActive}
            onOpen={onOpenCitation}
          />
        </div>
      </div>
    </div>
  );
}
