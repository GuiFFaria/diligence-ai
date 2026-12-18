"use client";

import { Check, Copy, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnimatedBadge, type AnimatedBadgeStatus } from "@/components/motion/animated-badge";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import type { Citation } from "@/lib/api/types";
import { AnswerBody } from "./answer-body";
import type { Turn } from "./types";
import { DraftBody } from "./draft-body";
import { STAGE_LABEL } from "./stage";
import { ErrorState, PendingState } from "./turn-states";
import { cn } from "@/lib/utils";

interface TurnViewProps {
  turn: Turn;
  activeIndex?: number;
  onOpenCitation: (turnId: string, citation: Citation, trigger: HTMLElement) => void;
  onRetry: (id: string) => void;
}

/** Badge for outcomes worth noticing. A plain successful answer has none. */
export function turnBadge(
  turn: Turn,
): { status: AnimatedBadgeStatus; label: string } | null {
  if (turn.status === "error") return { status: "danger", label: "Failed" };
  if (turn.status !== "done") return null;
  const r = turn.response;
  if (!r || !r.found) return { status: "neutral", label: "Not found" };
  if (r.conflicts.length > 0 || r.warnings.length > 0)
    return { status: "warning", label: "Needs review" };
  return null;
}

/** What a screen reader hears. Tokens are never announced; only the stage and the outcome are. */
export function announcementFor(turn: Turn): string {
  switch (turn.status) {
    case "pending":
      return `${STAGE_LABEL[turn.stage ?? "retrieving"]}.`;
    case "streaming":
      return turn.stage === "checking_conflicts"
        ? `${STAGE_LABEL.checking_conflicts}.`
        : "Writing the answer. This is an unverified draft.";
    case "done":
      return turn.response?.found ? "Answer ready and checked." : "Nothing found in the provided documents.";
    case "error":
      return "";
  }
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={copied ? "Copied" : "Copy answer"}
      title="Copy answer"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable: nothing to confirm */
        }
      }}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}

export function TurnView({ turn, activeIndex, onOpenCitation, onRetry }: TurnViewProps) {
  const ref = useRef<HTMLElement>(null);

  // A new turn brings its own question to the top of the view.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const working = turn.status === "pending" || turn.status === "streaming";
  const streaming = turn.status === "streaming";
  // True once this turn has been running in this session (so its answer replaced a live draft or spinner).
  const [wasRunning, setWasRunning] = useState(working);
  if (working && !wasRunning) setWasRunning(true);
  const badge = turnBadge(turn);

  return (
    <article
      ref={ref}
      aria-labelledby={`${turn.id}-q`}
      aria-busy={working}
      className="group scroll-mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5">
          <h2
            id={`${turn.id}-q`}
            className="whitespace-pre-wrap break-words text-[0.95rem] font-normal leading-relaxed"
          >
            {turn.question}
          </h2>
        </div>
      </div>

      <div className="mt-5 flex gap-3">
        <Logo size={28} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p role="status" aria-live="polite" className="sr-only">
            {announcementFor(turn)}
          </p>
          {turn.status === "pending" ? <PendingState stage={turn.stage} /> : null}
          {turn.status === "error" && turn.error ? (
            <ErrorState error={turn.error} onRetry={() => onRetry(turn.id)} />
          ) : null}
          {streaming ? (
            <div className="-ml-[18px] border-l-2 border-dashed border-cite/50 pl-4">
              <DraftBody draft={turn.draft ?? ""} stage={turn.stage} />
            </div>
          ) : null}
          {turn.status === "done" && turn.response ? (
            // Same left offset as the draft's rule, now invisible, so the text does not shift on the swap.
            <div
              className={cn(
                "-ml-[18px] border-l-2 border-transparent pl-4",
                "animate-in fade-in duration-300",
              )}
            >
              <AnswerBody
                response={turn.response}
                withdrewDraft={turn.withdrewDraft}
                settling={wasRunning}
                activeIndex={activeIndex}
                onOpenCitation={(c, el) => onOpenCitation(turn.id, c, el)}
              />
            </div>
          ) : null}

          {!working ? (
            <div className="mt-3 flex items-center gap-2">
              {badge ? (
                <AnimatedBadge status={badge.status} size="sm">
                  {badge.label}
                </AnimatedBadge>
              ) : null}
              <time
                dateTime={new Date(turn.createdAt).toISOString()}
                className="font-mono text-[11px] text-muted-foreground"
              >
                {timeFormat.format(turn.createdAt)}
              </time>
              <div className="flex items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onRetry(turn.id)}
                  aria-label={`Ask again: ${turn.question}`}
                  title="Ask again"
                >
                  <RotateCw />
                </Button>
                {turn.response?.found ? <CopyButton text={turn.response.text} /> : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
