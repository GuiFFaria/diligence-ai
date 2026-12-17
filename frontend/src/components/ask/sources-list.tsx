"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/motion/card";
import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { CitationMeta } from "./citation-meta";

interface SourcesListProps {
  citations: Citation[];
  activeIndex?: number;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

export function SourcesList({
  citations,
  activeIndex,
  onOpen,
}: SourcesListProps) {
  if (citations.length === 0) return null;
  return (
    <Card size="compact" aria-label="Sources" role="region">
      <CardHeader>
        <CardTitle as="h3" className="text-sm">
          Sources
        </CardTitle>
        <CardDescription>
          {citations.length} cited {citations.length === 1 ? "passage" : "passages"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {citations.map((c) => {
            const active = activeIndex === c.index;
            return (
              <li key={c.index}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={(e) => onOpen(c, e.currentTarget)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border bg-background/40 px-3 py-2 text-left transition-colors",
                    "hover:border-border-strong hover:bg-muted/50",
                    "outline-none focus-visible:ring-2 focus-visible:ring-cite",
                    active && "border-cite/50 bg-cite-soft/50",
                  )}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-md border border-cite/25 bg-cite-soft font-sans text-[10px] font-semibold tabular-nums text-cite">
                    {c.index}
                  </span>
                  <CitationMeta citation={c} />
                </button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
