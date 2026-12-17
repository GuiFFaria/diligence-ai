"use client";

import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface CitationChipProps {
  citation: Citation;
  active?: boolean;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

/** Inline `[n]` marker rendered as a button that opens the source panel. */
export function CitationChip({ citation, active, onOpen }: CitationChipProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={active || undefined}
      aria-label={`Source ${citation.index}: ${citation.document}, ${citation.section}`}
      onClick={(e) => onOpen(citation, e.currentTarget)}
      className={cn(
        "mx-px inline-flex h-[1.35em] min-w-[1.5em] -translate-y-px items-center justify-center rounded-md px-1",
        "align-baseline font-sans text-[0.68em] font-semibold tabular-nums leading-none",
        "border border-cite/25 bg-cite-soft text-cite transition-[background-color,color,transform] duration-150",
        "hover:bg-cite hover:text-cite-foreground active:scale-95",
        "outline-none focus-visible:ring-2 focus-visible:ring-cite focus-visible:ring-offset-1 focus-visible:ring-offset-background",
        active && "bg-cite text-cite-foreground",
      )}
    >
      {citation.index}
    </button>
  );
}
