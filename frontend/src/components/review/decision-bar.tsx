"use client";

import { Check, X } from "lucide-react";
import { useId, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { NOTE_MAX, type ReviewDecision } from "@/lib/api/extraction-types";
import { noteError } from "@/lib/extraction/review";
import { cn } from "@/lib/utils";

function Kbd({ children }: { children: string }) {
  return (
    <kbd
      aria-hidden
      className="ml-1 rounded border border-current/25 px-1 font-mono text-[10px] leading-4 opacity-70"
    >
      {children}
    </kbd>
  );
}

interface DecisionBarProps {
  note: string;
  onNoteChange: (note: string) => void;
  /** Why Accept is unavailable, shown next to it. */
  acceptBlocked: string | null;
  saving: ReviewDecision | null;
  onDecide: (decision: ReviewDecision) => void;
  noteRef: Ref<HTMLTextAreaElement>;
}

export function DecisionBar({
  note,
  onNoteChange,
  acceptBlocked,
  saving,
  onDecide,
  noteRef,
}: DecisionBarProps) {
  const id = useId();
  const blockedId = `${id}-blocked`;
  const error = noteError(note);
  const busy = saving !== null;
  const nearLimit = note.length > NOTE_MAX * 0.9;

  return (
    <section
      aria-label="Your decision"
      className="sticky bottom-0 z-10 space-y-3 border-t bg-background px-1 pb-4 pt-4"
    >
      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor={`${id}-note`} className="text-sm font-medium">
            Note <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <span
            className={cn(
              "font-mono text-[11px] tabular-nums text-muted-foreground",
              (nearLimit || error) && "text-amber-700 dark:text-amber-300",
              error && "font-medium text-destructive",
            )}
          >
            {note.length}/{NOTE_MAX}
          </span>
        </div>
        <textarea
          id={`${id}-note`}
          ref={noteRef}
          value={note}
          rows={2}
          disabled={busy}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-note-error` : undefined}
          placeholder="Why you accepted or rejected it"
          onChange={(e) => onNoteChange(e.target.value)}
          onKeyDown={(e) => {
            // Escape leaves the box so the queue shortcuts work again.
            if (e.key === "Escape") e.currentTarget.blur();
          }}
          className="w-full resize-none rounded-lg border bg-background px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-border-strong focus-visible:ring-2 focus-visible:ring-cite disabled:opacity-60 aria-invalid:border-destructive dark:bg-input/30"
        />
        {error ? (
          <p id={`${id}-note-error`} className="mt-1 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="lg"
          disabled={busy || acceptBlocked !== null || error !== null}
          aria-describedby={acceptBlocked ? blockedId : undefined}
          aria-keyshortcuts="A"
          onClick={() => onDecide("accept")}
        >
          <Check data-icon="inline-start" />
          {saving === "accept" ? "Saving…" : "Accept"}
          <Kbd>A</Kbd>
        </Button>
        <Button
          size="lg"
          variant="destructive"
          disabled={busy || error !== null}
          aria-keyshortcuts="R"
          onClick={() => onDecide("reject")}
        >
          <X data-icon="inline-start" />
          {saving === "reject" ? "Saving…" : "Reject"}
          <Kbd>R</Kbd>
        </Button>
        {acceptBlocked ? (
          <p id={blockedId} className="min-w-0 flex-1 basis-60 text-xs text-muted-foreground">
            {acceptBlocked}
          </p>
        ) : (
          <p className="hidden text-xs text-muted-foreground sm:block">
            Saved only when the server confirms it.
          </p>
        )}
      </div>
    </section>
  );
}
