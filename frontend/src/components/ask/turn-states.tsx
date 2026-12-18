"use client";

import { Check, SearchX, ServerCrash } from "lucide-react";
import { useEffect, useState } from "react";
import { Loader } from "@/components/motion/loader";
import { Button } from "@/components/ui/button";
import type { ApiError } from "@/lib/api/errors";
import type { StreamStage } from "@/lib/api/stream-types";
import { STAGE_LABEL, STAGE_SHORT } from "./stage";

const STEPS: StreamStage[] = ["retrieving", "screening", "answering"];

/** Where the pipeline is. Position is spelled out in text and icons, not only colour. */
function StageSteps({ stage }: { stage: StreamStage | undefined }) {
  const at = stage ? Math.max(0, STEPS.indexOf(stage === "checking_conflicts" ? "answering" : stage)) : 0;
  return (
    <ol aria-label="Progress" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
      {STEPS.map((step, i) => {
        const done = stage !== undefined && i < at;
        const current = i === at;
        return (
          <li
            key={step}
            aria-current={current ? "step" : undefined}
            className={
              current
                ? "flex items-center gap-1.5 rounded-full bg-cite-soft px-2.5 py-1 font-medium text-cite"
                : done
                  ? "flex items-center gap-1.5 px-2 py-1 text-muted-foreground"
                  : "flex items-center gap-1.5 px-2 py-1 text-muted-foreground/60"
            }
          >
            {done ? <Check aria-hidden className="size-3" /> : <span aria-hidden className="font-mono">{i + 1}</span>}
            {STAGE_SHORT[step]}
            {done ? <span className="sr-only"> (done)</span> : null}
            {current ? <span className="sr-only"> (in progress)</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Before the first token: what the pipeline is doing, so the retrieve and screen phase does not look frozen. */
export function PendingState({ stage }: { stage?: StreamStage }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <Loader variant="ascii-braille" size={18} label="Preparing answer" />
        <span>
          {STAGE_LABEL[stage ?? "retrieving"]}
          <span className="tabular-nums"> · {seconds}s</span>
        </span>
        <StageSteps stage={stage} />
      </div>
      <div aria-hidden className="space-y-2.5">
        {[100, 92, 64].map((w) => (
          <div
            key={w}
            style={{ width: `${w}%` }}
            className="h-3.5 animate-pulse rounded-md bg-muted"
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Answers usually take 10 to 45 seconds.
      </p>
    </div>
  );
}

export function NotFoundState({ text, withdrewDraft }: { text: string; withdrewDraft?: boolean }) {
  return (
    <div className="flex gap-4 rounded-xl border border-dashed bg-muted/30 px-5 py-4">
      <SearchX aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">Not found in the provided documents</p>
        <p className="text-sm text-muted-foreground">{text}</p>
        {withdrewDraft ? (
          <p className="text-sm text-muted-foreground">
            A draft was written while the answer was being checked, but the documents did not support it, so it was
            withdrawn.
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Try rephrasing, or check that the relevant filing is in the data room.
        </p>
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const { title, hint } = error.describe();
  return (
    <div
      role="alert"
      className="flex gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4"
    >
      <ServerCrash aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="font-medium text-destructive">{title}</p>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}
