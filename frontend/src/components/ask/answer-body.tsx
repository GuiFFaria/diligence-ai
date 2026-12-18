"use client";

import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "@/lib/ease";
import type { AskResponse, Citation } from "@/lib/api/types";
import { AnswerText } from "./answer-text";
import { ConflictCard } from "./conflict-card";
import { SourcesList } from "./sources-list";
import { NotFoundState } from "./turn-states";
import { WarningBanner } from "./warning-banner";

interface AnswerBodyProps {
  response: AskResponse;
  /** The answer has just replaced a streamed draft: ease the warning banner in instead of pushing the text down. */
  settling?: boolean;
  /** The draft was withdrawn because the verified answer is "not found". */
  withdrewDraft?: boolean;
  activeIndex?: number;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
}

/** Everything that renders from a response. It only ever renders a verified `final` response: a streamed draft never reaches it. */
export function AnswerBody({
  response,
  withdrewDraft,
  settling,
  activeIndex,
  onOpenCitation,
}: AnswerBodyProps) {
  const reduceMotion = useReducedMotion();
  const easeIn = settling && !reduceMotion && response.warnings.length > 0;
  return (
    <div className="flex flex-col gap-5">
      {easeIn ? (
        // The banner sits above the text, which was already on screen as a draft: grow it open.
        <motion.div
          initial={{ height: 0, opacity: 0, marginBottom: -20 }}
          animate={{ height: "auto", opacity: 1, marginBottom: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="overflow-hidden"
        >
          <WarningBanner warnings={response.warnings} />
        </motion.div>
      ) : (
        <div className="empty:hidden">
          <WarningBanner warnings={response.warnings} />
        </div>
      )}
      {response.found ? (
        <AnswerText
          text={response.text}
          citations={response.citations}
          activeIndex={activeIndex}
          onOpenCitation={onOpenCitation}
        />
      ) : (
        <NotFoundState text={response.text} withdrewDraft={withdrewDraft} />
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
