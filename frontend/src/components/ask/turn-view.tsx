"use client";

import { ChevronDown, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AnimatedBadge, type AnimatedBadgeStatus } from "@/components/motion/animated-badge";
import { Button } from "@/components/ui/button";
import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { AnswerBody } from "./answer-body";
import type { Turn } from "./types";
import { ErrorState, PendingState } from "./turn-states";

interface TurnViewProps {
  turn: Turn;
  number: number;
  activeIndex?: number;
  expandActive: boolean;
  onOpenCitation: (turnId: string, citation: Citation, trigger: HTMLElement) => void;
  onRetry: (id: string) => void;
}

export function turnBadge(turn: Turn): { status: AnimatedBadgeStatus; label: string } {
  if (turn.status === "pending" || turn.status === "streaming")
    return { status: "loading", label: "Working" };
  if (turn.status === "error") return { status: "danger", label: "Failed" };
  const r = turn.response;
  if (!r || !r.found) return { status: "neutral", label: "Not found" };
  if (r.conflicts.length > 0 || r.warnings.length > 0)
    return { status: "warning", label: "Needs review" };
  return { status: "success", label: "Answered" };
}

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

export function TurnView({
  turn,
  number,
  activeIndex,
  expandActive,
  onOpenCitation,
  onRetry,
}: TurnViewProps) {
  const ref = useRef<HTMLElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  // A new turn brings its own question to the top of the view.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const working = turn.status === "pending" || turn.status === "streaming";
  const showsResponse = turn.status === "done" || turn.status === "streaming";
  const badge = turnBadge(turn);
  const bodyId = `${turn.id}-body`;

  return (
    <article
      ref={ref}
      aria-labelledby={`${turn.id}-q`}
      aria-busy={working}
      className="scroll-mt-6 animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <header className="flex items-start gap-3 sm:gap-4">
        <span
          aria-hidden
          className="mt-1.5 font-mono text-xs font-medium tabular-nums text-muted-foreground"
        >
          Q{number}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${turn.id}-q`} className="text-lg font-medium leading-snug text-balance">
            {turn.question}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <AnimatedBadge status={badge.status} size="sm">
              {badge.label}
            </AnimatedBadge>
            <time
              dateTime={new Date(turn.createdAt).toISOString()}
              className="font-mono text-[11px] text-muted-foreground"
            >
              {timeFormat.format(turn.createdAt)}
            </time>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={working}
            onClick={() => onRetry(turn.id)}
            aria-label={`Ask again: ${turn.question}`}
            title="Ask again"
          >
            <RotateCw />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            aria-label={collapsed ? "Expand answer" : "Collapse answer"}
          >
            <ChevronDown className={cn("transition-transform", collapsed && "-rotate-90")} />
          </Button>
        </div>
      </header>
      {collapsed ? null : (
        <div id={bodyId} className="mt-4 border-t pt-5 sm:ml-9">
          {turn.status === "pending" ? <PendingState /> : null}
          {turn.status === "error" && turn.error ? (
            <ErrorState error={turn.error} onRetry={() => onRetry(turn.id)} />
          ) : null}
          {showsResponse && turn.response ? (
            <AnswerBody
              response={turn.response}
              streaming={turn.status === "streaming"}
              activeIndex={activeIndex}
              expandActive={expandActive}
              onOpenCitation={(c, el) => onOpenCitation(turn.id, c, el)}
            />
          ) : null}
        </div>
      )}
    </article>
  );
}
