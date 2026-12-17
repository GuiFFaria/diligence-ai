"use client";

import { Check, Copy, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnimatedBadge, type AnimatedBadgeStatus } from "@/components/motion/animated-badge";
import { Button } from "@/components/ui/button";
import type { Citation } from "@/lib/api/types";
import { AnswerBody } from "./answer-body";
import type { Turn } from "./types";
import { ErrorState, PendingState } from "./turn-states";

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
  const showsResponse = turn.status === "done" || turn.status === "streaming";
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
        <span
          aria-hidden
          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-cite font-mono text-[11px] font-semibold text-cite-foreground"
        >
          d/
        </span>
        <div className="min-w-0 flex-1">
          {turn.status === "pending" ? <PendingState /> : null}
          {turn.status === "error" && turn.error ? (
            <ErrorState error={turn.error} onRetry={() => onRetry(turn.id)} />
          ) : null}
          {showsResponse && turn.response ? (
            <AnswerBody
              response={turn.response}
              streaming={turn.status === "streaming"}
              activeIndex={activeIndex}
              onOpenCitation={(c, el) => onOpenCitation(turn.id, c, el)}
            />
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
