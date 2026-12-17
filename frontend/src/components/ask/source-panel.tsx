"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { Citation } from "@/lib/api/types";
import { EASE_OUT } from "@/lib/ease";
import { pageLabel } from "./citation-meta";

interface SourcePanelProps {
  citation: Citation;
  onClose: () => void;
}

/**
 * Non-modal side panel: focus moves to the close button on open, Escape
 * closes it, and the parent returns focus to whatever opened it.
 */
export function SourcePanel({ citation, onClose }: SourcePanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <motion.div
        aria-hidden
        onClick={onClose}
        className="fixed inset-0 z-30 bg-background/60 backdrop-blur-[2px] lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.aside
        role="dialog"
        aria-modal="false"
        aria-labelledby="source-panel-title"
        initial={{ opacity: 0, x: 32 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 32 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        className="fixed inset-y-0 right-0 z-40 flex w-[min(26rem,100vw)] flex-col border-l bg-background shadow-2xl lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
      >
        <header className="flex items-start gap-3 border-b px-5 py-4">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-cite/25 bg-cite-soft font-sans text-[11px] font-semibold tabular-nums text-cite">
            {citation.index}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Source
            </p>
            <h2
              id="source-panel-title"
              className="break-words font-mono text-sm font-semibold"
            >
              {citation.document}
            </h2>
          </div>
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close source panel"
          >
            <X />
          </Button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Document</dt>
            <dd className="font-mono">{citation.document}</dd>
            <dt className="text-muted-foreground">Section</dt>
            <dd>{citation.section}</dd>
            <dt className="text-muted-foreground">Page</dt>
            <dd>{citation.page === null ? "Not available" : pageLabel(citation.page)}</dd>
          </dl>
          <figure>
            <figcaption className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Retrieved passage
            </figcaption>
            <blockquote className="border-l-2 border-cite pl-4 font-serif text-[1.0625rem] leading-[1.75]">
              {citation.snippet}
            </blockquote>
          </figure>
        </div>
      </motion.aside>
    </>
  );
}
