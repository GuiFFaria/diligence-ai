"use client";

import { AnimatePresence } from "motion/react";
import { FileSearch, FolderOpen } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { LoadError, LoadingState } from "@/components/shared/load-states";
import { ScreenHeader } from "@/components/shared/screen-header";
import {
  listDocuments,
  listExtractions,
  listFields,
} from "@/lib/api/extraction-client";
import type { ExtractedItem, Extraction } from "@/lib/api/extraction-types";
import { useResource } from "@/lib/hooks/use-resource";
import { isPending } from "@/lib/extraction/view";
import { FieldCard, plural } from "./field-card";
import { ItemPanel } from "./item-panel";

interface OpenItem {
  field: string;
  fieldLabel: string;
  item: ExtractedItem;
  reviewed: boolean;
}

function EmptyNote({ icon: Icon, title, children }: { icon: typeof FolderOpen; title: string; children: string }) {
  return (
    <div className="flex gap-4 rounded-xl border border-dashed bg-muted/30 px-5 py-5">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}

function Summary({ results, total }: { results: Extraction[]; total: number }) {
  const review = results.filter((r) => r.review_status === "needs_review").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const parts = [`${results.length} of ${plural(total, "field")} extracted`];
  if (review > 0) parts.push(`${review} need review`);
  if (failed > 0) parts.push(`${failed} failed`);
  return <p className="mb-4 font-mono text-xs text-muted-foreground">{parts.join(" · ")}</p>;
}

export function ExtractionScreen() {
  const docs = useResource("documents", (s) => listDocuments(s));
  const fields = useResource("fields", (s) => listFields(s));
  // The Data room links here with ?document=<name>.
  const [picked, setPicked] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("document"),
  );
  const [open, setOpen] = useState<OpenItem | null>(null);
  const trigger = useRef<HTMLElement | null>(null);

  const ready = useMemo(
    () => (docs.resource.status === "ready" ? docs.resource.data.filter((d) => d.status === "ready") : []),
    [docs.resource],
  );
  const hidden = docs.resource.status === "ready" ? docs.resource.data.length - ready.length : 0;
  const selected = ready.find((d) => d.name === picked)?.name ?? ready[0]?.name ?? null;

  const results = useResource(
    selected,
    useCallback((signal: AbortSignal) => listExtractions({ document: selected ?? undefined }, signal), [selected]),
  );

  const openItem = useCallback((next: OpenItem, el: HTMLElement) => {
    trigger.current = el;
    setOpen(next);
  }, []);
  const closePanel = useCallback(() => {
    setOpen(null);
    trigger.current?.focus();
    trigger.current = null;
  }, []);

  const picker = (
    <div className="flex flex-col gap-1">
      <label htmlFor="document-picker" className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        Document
      </label>
      <select
        id="document-picker"
        value={selected ?? ""}
        disabled={ready.length === 0}
        onChange={(e) => {
          setPicked(e.target.value);
          setOpen(null);
        }}
        className="h-9 min-w-52 rounded-lg border bg-background px-3 font-mono text-sm outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-cite disabled:opacity-50 dark:bg-input/30"
      >
        {ready.length === 0 ? <option value="">No documents</option> : null}
        {ready.map((d) => (
          <option key={d.id} value={d.name}>
            {d.name}
          </option>
        ))}
      </select>
    </div>
  );

  let body;
  if (docs.resource.status === "loading" || fields.resource.status === "loading") {
    body = <LoadingState label="Loading documents" />;
  } else if (docs.resource.status === "error") {
    body = <LoadError error={docs.resource.error} onRetry={docs.reload} />;
  } else if (fields.resource.status === "error") {
    body = <LoadError error={fields.resource.error} onRetry={fields.reload} />;
  } else if (ready.length === 0) {
    body = (
      <EmptyNote icon={FolderOpen} title="No documents ready yet">
        Extraction runs on documents that finished processing. Upload a filing to the data room and it will appear here.
      </EmptyNote>
    );
  } else if (results.resource.status === "loading") {
    body = <LoadingState label={`Loading extractions for ${selected}`} />;
  } else if (results.resource.status === "error") {
    body = <LoadError error={results.resource.error} onRetry={results.reload} />;
  } else if (results.resource.data.length === 0) {
    body = (
      <EmptyNote icon={FileSearch} title={`No extraction yet for ${selected}`}>
        The document is ready, but no fields have been extracted from it. Run the extraction pipeline on it to fill in revenue concentration, change of control, covenants and key risks.
      </EmptyNote>
    );
  } else {
    const byField = new Map(results.resource.data.map((r) => [r.field, r]));
    const fieldList = fields.resource.data;
    body = (
      <>
        <Summary results={results.resource.data} total={fieldList.length} />
        <div className="space-y-4 pb-16">
          {fieldList.map((field) => (
            <FieldCard
              key={field.name}
              field={field}
              result={byField.get(field.name)}
              onOpen={(item, el) => openItem(
                  {
                    field: field.name,
                    fieldLabel: field.label,
                    item,
                    reviewed: !isPending(byField.get(field.name) ?? { review_status: "needs_review" }),
                  },
                  el,
                )}
            />
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <ScreenHeader
          title="Extraction"
          description="Four diligence fields pulled from each filing. Every item carries the verbatim quote it came from."
        >
          {picker}
        </ScreenHeader>
        {hidden > 0 ? (
          <p className="-mt-3 mb-5 text-xs text-muted-foreground">
            {plural(hidden, "document")} still processing or failed, not shown.
          </p>
        ) : null}
        {body}
      </div>
      <AnimatePresence>
        {open ? (
          <ItemPanel
            key="panel"
            field={open.field}
            fieldLabel={open.fieldLabel}
            item={open.item}
            reviewed={open.reviewed}
            onClose={closePanel}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
