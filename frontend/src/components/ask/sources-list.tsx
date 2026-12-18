"use client";

import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";

interface SourcesListProps {
  citations: Citation[];
  activeIndex?: number;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

/** Compact one-line source list: a label followed by small wrapped pills. */
export function SourcesList({ citations, activeIndex, onOpen }: SourcesListProps) {
  if (citations.length === 0) return null;
  return (
    <section
      aria-label="Sources"
      className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t pt-3"
    >
      <h3 className="mr-1 font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
        Sources
      </h3>
      <ul className="contents">
        {citations.map((c) => (
          <li key={c.index} className="contents">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Source ${c.index}: ${c.document}, ${c.section}`}
              title={c.section}
              onClick={(e) => onOpen(c, e.currentTarget)}
              className={cn(
                "inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border bg-card px-1.5 text-xs transition-colors",
                "hover:border-border-strong hover:bg-muted/60",
                "outline-none focus-visible:ring-2 focus-visible:ring-cite",
                activeIndex === c.index && "border-cite/50 bg-cite-soft/60",
              )}
            >
              <span className="grid size-4 shrink-0 place-items-center rounded bg-cite-soft font-sans text-[10px] font-semibold tabular-nums text-cite">
                {c.index}
              </span>
              <span className="truncate font-mono text-[11px]">{c.document}</span>
              <span className="shrink-0 text-muted-foreground">
                {c.page !== null ? `p. ${c.page}` : c.section.split(".")[0]}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
