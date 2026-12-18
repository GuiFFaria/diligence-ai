"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { pageLabel } from "@/components/ask/citation-meta";
import { Button } from "@/components/ui/button";
import { EASE_OUT } from "@/lib/ease";

export interface PassageSource {
  document: string;
  section: string;
  page: number | null;
  /** The passage or quote shown in full. */
  text: string;
}

interface PassagePanelProps {
  source: PassageSource;
  /** Small label above the document name, e.g. "Source". */
  eyebrow: string;
  /** Caption over the passage, e.g. "Retrieved passage". */
  passageLabel: string;
  closeLabel: string;
  /** Marker before the heading (a citation number, a confidence badge). */
  badge?: ReactNode;
  /** Extra content under the passage (item details, flags). */
  children?: ReactNode;
  onClose: () => void;
}

/**
 * Non-modal side panel: focus moves to the close button on open, Escape
 * closes it, and the parent returns focus to whatever opened it.
 * Shared by the Ask source panel and the extraction quote panel.
 */
export function PassagePanel({
  source,
  eyebrow,
  passageLabel,
  closeLabel,
  badge,
  children,
  onClose,
}: PassagePanelProps) {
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
        className="fixed inset-0 z-30 bg-background/60 backdrop-blur-[2px]"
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
        className="fixed inset-y-0 right-0 z-40 flex w-[min(26rem,100vw)] flex-col border-l bg-background shadow-2xl"
      >
        <header className="flex items-start gap-3 border-b px-5 py-4">
          {badge}
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {eyebrow}
            </p>
            <h2 id="source-panel-title" className="break-words font-mono text-sm font-semibold">
              {source.document}
            </h2>
          </div>
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <X />
          </Button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Document</dt>
            <dd className="font-mono">{source.document}</dd>
            <dt className="text-muted-foreground">Section</dt>
            <dd>{source.section}</dd>
            <dt className="text-muted-foreground">Page</dt>
            <dd>{source.page === null ? "Not available" : pageLabel(source.page)}</dd>
          </dl>
          <figure>
            <figcaption className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {passageLabel}
            </figcaption>
            <blockquote className="border-l-2 border-cite pl-4 font-serif text-[1.0625rem] leading-[1.75]">
              {source.text}
            </blockquote>
          </figure>
          {children}
        </div>
      </motion.aside>
    </>
  );
}
