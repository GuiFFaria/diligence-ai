"use client";

import { ArrowUpRight } from "lucide-react";
import { API_MODE } from "@/lib/api/client";

const PROMPTS: { question: string; demo: string }[] = [
  { question: "What are Hertz's main fleet depreciation risks?", demo: "answer with sources" },
  { question: "Is there any outstanding debt in the target company?", demo: "conflicting sources" },
  { question: "What did the CEO say about the unknown subsidiary?", demo: "not found" },
  { question: "Trigger a backend error", demo: "error mid-stream" },
  { question: "Simulate a dropped connection", demo: "stream cut off" },
];

export function EmptyState({ onPick }: { onPick: (q: string) => void }) {
  const mock = API_MODE === "mock";
  return (
    <section aria-label="Suggested questions" className="py-6">
      <p className="mb-6 max-w-xl text-sm text-muted-foreground">
        Answers cite the page and section they came from. Conflicts between
        documents are flagged, never smoothed over.
      </p>
      <h2 className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        Try asking
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {PROMPTS.map(({ question, demo }) => (
          <li key={question}>
            <button
              type="button"
              onClick={() => onPick(question)}
              className="group flex h-full w-full items-start justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left text-sm outline-none transition-colors hover:border-border-strong hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-cite"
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
    </section>
  );
}
