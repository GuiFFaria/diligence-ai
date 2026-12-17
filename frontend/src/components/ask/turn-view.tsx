"use client";

import { useEffect, useRef } from "react";
import type { Citation } from "@/lib/api/types";
import { AnswerBody } from "./answer-body";
import type { Turn } from "./types";
import { ErrorState, PendingState } from "./turn-states";

interface TurnViewProps {
  turn: Turn;
  number: number;
  activeCitation?: Citation;
  onOpenCitation: (citation: Citation, trigger: HTMLElement) => void;
  onRetry: (id: string) => void;
}

export function TurnView({
  turn,
  number,
  activeCitation,
  onOpenCitation,
  onRetry,
}: TurnViewProps) {
  const ref = useRef<HTMLElement>(null);

  // A new turn brings its own question to the top of the view.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const showsResponse = turn.status === "done" || turn.status === "streaming";

  return (
    <article
      ref={ref}
      aria-labelledby={`${turn.id}-q`}
      aria-busy={turn.status === "pending" || turn.status === "streaming"}
      className="scroll-mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <header className="flex gap-4">
        <span
          aria-hidden
          className="mt-1 font-mono text-xs font-medium tabular-nums text-muted-foreground"
        >
          Q{number}
        </span>
        <h2 id={`${turn.id}-q`} className="text-lg font-medium leading-snug text-balance">
          {turn.question}
        </h2>
      </header>
      <div className="mt-4 border-t pt-5 sm:ml-9">
        {turn.status === "pending" ? <PendingState /> : null}
        {turn.status === "error" && turn.error ? (
          <ErrorState error={turn.error} onRetry={() => onRetry(turn.id)} />
        ) : null}
        {showsResponse && turn.response ? (
          <AnswerBody
            response={turn.response}
            streaming={turn.status === "streaming"}
            activeIndex={
              activeCitation && turn.response.citations.includes(activeCitation)
                ? activeCitation.index
                : undefined
            }
            onOpenCitation={onOpenCitation}
          />
        ) : null}
      </div>
    </article>
  );
}
