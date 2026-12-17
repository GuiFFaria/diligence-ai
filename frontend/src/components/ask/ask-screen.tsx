"use client";

import { AnimatePresence } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { API_MODE } from "@/lib/api/client";
import type { Citation } from "@/lib/api/types";
import { EmptyState } from "./empty-state";
import { QuestionBox } from "./question-box";
import { SourcePanel } from "./source-panel";
import { TurnView } from "./turn-view";
import { useAsk } from "./use-ask";

export function AskScreen() {
  const { turns, ask, retry, busy } = useAsk();
  const [open, setOpen] = useState<Citation | null>(null);
  const trigger = useRef<HTMLElement | null>(null);

  const openCitation = useCallback((citation: Citation, el: HTMLElement) => {
    // Keep the first opener so closing returns focus to where the reader was.
    if (!trigger.current || !trigger.current.isConnected) trigger.current = el;
    setOpen(citation);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(null);
    trigger.current?.focus();
    trigger.current = null;
  }, []);

  return (
    <div className="flex min-h-0 flex-1">
      <section aria-label="Ask" className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center justify-between border-b px-4 sm:px-6">
          <h1 className="sr-only">Ask</h1>
          <span className="text-sm font-medium">Ask</span>
          {API_MODE === "mock" ? (
            <AnimatedBadge status="info" size="sm" showIcon={false}>
              Mock data
            </AnimatedBadge>
          ) : (
            <AnimatedBadge status="success" size="sm">
              Live API
            </AnimatedBadge>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
            {turns.length === 0 ? (
              <EmptyState onPick={ask} />
            ) : (
              <div className="space-y-12 pb-24">
                {turns.map((turn, i) => (
                  <TurnView
                    key={turn.id}
                    turn={turn}
                    number={i + 1}
                    activeCitation={open ?? undefined}
                    onOpenCitation={openCitation}
                    onRetry={retry}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t bg-background/80 px-4 pb-4 pt-3 backdrop-blur sm:px-6">
          <QuestionBox busy={busy} onSubmit={ask} />
        </div>
      </section>

      <AnimatePresence>
        {open ? <SourcePanel key="panel" citation={open} onClose={closePanel} /> : null}
      </AnimatePresence>
    </div>
  );
}
