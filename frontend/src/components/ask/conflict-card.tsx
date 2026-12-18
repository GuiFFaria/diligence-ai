"use client";

import { Scale } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/motion/card";
import type { Citation, Conflict } from "@/lib/api/types";
import { CitationMeta } from "./citation-meta";

interface ConflictCardProps {
  conflict: Conflict;
  onOpen: (citation: Citation, trigger: HTMLElement) => void;
}

export function ConflictCard({ conflict, onOpen }: ConflictCardProps) {
  return (
    <Card className="border-amber-500/40 bg-amber-500/[0.04]">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Scale aria-hidden className="size-4 text-amber-600 dark:text-amber-400" />
          <CardTitle as="h3" className="text-sm">
            Possible conflict: <span className="font-semibold">{conflict.fact}</span>
          </CardTitle>
          <span className="rounded-full border border-amber-500/40 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Advisory, review before relying
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm leading-relaxed">{conflict.summary}</p>
        <ul className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(15rem,1fr))]">
          {conflict.claims.map((claim) => (
            <li
              key={claim.source.index}
              className="flex flex-col gap-2 rounded-xl border bg-card p-3"
            >
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Open source ${claim.source.index}: ${claim.source.document}`}
                onClick={(e) => onOpen(claim.source, e.currentTarget)}
                className="-m-1 flex items-center gap-2.5 rounded-lg p-1 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-cite"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-md border border-cite/25 bg-cite-soft font-sans text-[11px] font-semibold tabular-nums text-cite">
                  {claim.source.index}
                </span>
                <CitationMeta citation={claim.source} />
              </button>
              <blockquote className="border-l-2 border-amber-500/60 pl-3 font-serif text-[0.95rem] leading-relaxed">
                “{claim.quote}”
              </blockquote>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
