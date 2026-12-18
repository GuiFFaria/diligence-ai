import { PenLine } from "lucide-react";
import { Loader } from "@/components/motion/loader";
import type { StreamStage } from "@/lib/api/stream-types";
import { STAGE_LABEL } from "./stage";

/**
 * The text of an answer that is still being written. It is an unverified draft: it has no
 * citation chips (an inline `[1]` stays plain text), no sources, warnings or conflicts. Those
 * appear only when the server's final answer replaces it.
 *
 * It uses the same type as `AnswerText`, so the swap to the final text does not move the lines.
 */
export function DraftBody({ draft, stage }: { draft: string; stage?: StreamStage }) {
  return (
    <div>
      <p
        aria-live="off"
        className="font-serif text-base leading-[1.8] text-pretty whitespace-pre-wrap text-foreground/80"
      >
        {draft}
        <span
          aria-hidden
          className="ml-0.5 inline-block h-[1.1em] w-0.5 translate-y-[0.2em] animate-pulse bg-cite"
        />
      </p>
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <Loader variant="ascii-braille" size={14} label="Writing" />
        <PenLine aria-hidden className="size-3.5" />
        <span className="font-medium text-foreground/80">Writing… unverified draft</span>
        <span aria-hidden>·</span>
        <span>
          {stage === "checking_conflicts"
            ? STAGE_LABEL.checking_conflicts
            : "Sources and warnings appear once the answer is checked."}
        </span>
      </p>
    </div>
  );
}
