"use client";

import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { CitationMeta } from "./citation-meta";

interface SourcesListProps {
  citations: Citation[];
  activeIndex?: number;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

export function SourcesList({ citations, activeIndex, onOpen }: SourcesListProps) {
  if (citations.length === 0) return null;
  return (
    <section aria-label="Sources" className="mt-6">
      <h3 className="mb-2 font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        Sources
      </h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {citations.map((c) => (
          <li key={c.index}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(e) => onOpen(c, e.currentTarget)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors",
                "hover:border-border-strong hover:bg-muted/50",
                "outline-none focus-visible:ring-2 focus-visible:ring-cite",
                activeIndex === c.index && "border-cite/50 bg-cite-soft/50",
              )}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-md border border-cite/25 bg-cite-soft font-sans text-[11px] font-semibold tabular-nums text-cite">
                {c.index}
              </span>
              <CitationMeta citation={c} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
