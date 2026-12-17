"use client";

import { ArrowUpRight } from "lucide-react";
import { API_MODE } from "@/lib/api/client";

const PROMPTS: { question: string; demo: string }[] = [
  { question: "What are Hertz's main fleet depreciation risks?", demo: "answer with sources" },
  { question: "Is there any outstanding debt in the target company?", demo: "conflicting sources" },
  { question: "What did the CEO say about the unknown subsidiary?", demo: "not found" },
  { question: "Trigger a backend error", demo: "502 error" },
];

export function EmptyState({ onPick }: { onPick: (q: string) => void }) {
  const mock = API_MODE === "mock";
  return (
    <div className="flex min-h-[55vh] flex-col justify-center">
      <p className="font-mono text-xs uppercase tracking-wider text-cite">Data room</p>
      <h1 className="mt-3 max-w-xl font-serif text-4xl leading-[1.1] tracking-tight text-balance sm:text-5xl">
        Ask anything. Get answers you can <em className="text-cite">check</em>.
      </h1>
      <p className="mt-4 max-w-lg text-muted-foreground">
        Every claim links to the page and section it came from. Conflicts between
        documents are flagged, never smoothed over.
      </p>
      <ul className="mt-8 grid gap-2 sm:grid-cols-2">
        {PROMPTS.map(({ question, demo }) => (
          <li key={question}>
            <button
              type="button"
              onClick={() => onPick(question)}
              className="group flex h-full w-full items-start justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors hover:border-border-strong hover:bg-muted/50 outline-none focus-visible:ring-2 focus-visible:ring-cite"
            >
              <span>
                {question}
                {mock ? (
                  <span className="mt-1 block font-mono text-[11px] text-muted-foreground">
                    demo: {demo}
                  </span>
                ) : null}
              </span>
              <ArrowUpRight
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
