"use client";

import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface CitationChipProps {
  citation: Citation;
  active?: boolean;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

/** Inline evidence chip, e.g. `hertz-10k · p. 54`, that opens the source. */
export function CitationChip({ citation, active, onOpen }: CitationChipProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={active || undefined}
      aria-label={`Source ${citation.index}: ${citation.document}, ${citation.section}`}
      onClick={(e) => onOpen(citation, e.currentTarget)}
      className={cn(
        "mx-0.5 inline-flex h-[1.5em] max-w-[16em] -translate-y-px items-center gap-1 rounded-md px-1.5",
        "align-baseline font-mono text-[0.72em] font-medium leading-none",
        "border border-cite/25 bg-cite-soft text-cite transition-[background-color,color,transform] duration-150",
        "hover:bg-cite hover:text-cite-foreground active:scale-95",
        "outline-none focus-visible:ring-2 focus-visible:ring-cite focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        active && "bg-cite text-cite-foreground",
      )}
    >
      <span className="truncate">{citation.document}</span>
      {citation.page !== null ? (
        <span className="shrink-0 opacity-70">p. {citation.page}</span>
      ) : null}
    </button>
  );
}
