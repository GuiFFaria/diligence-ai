"use client";

import { PassagePanel } from "@/components/shared/passage-panel";
import type { ExtractedItem } from "@/lib/api/extraction-types";
import { summarizeItem } from "@/lib/extraction/data";
import { ConfidenceBadge } from "./badges";
import { FlagList } from "./item-view";

interface ItemPanelProps {
  field: string;
  fieldLabel: string;
  item: ExtractedItem;
  /** The result is not awaiting review, so flags read as a note. */
  reviewed: boolean;
  onClose: () => void;
}

/** Full quote with document, section and page, plus what the model extracted from it. */
export function ItemPanel({ field, fieldLabel, item, reviewed, onClose }: ItemPanelProps) {
  const { headline, rows } = summarizeItem(field, item.data);
  return (
    <PassagePanel
      source={{ document: item.document, section: item.section, page: item.page, text: item.quote }}
      eyebrow={fieldLabel}
      passageLabel="Verbatim quote"
      closeLabel="Close quote panel"
      onClose={onClose}
    >
      <section aria-label="Extracted from this quote" className="space-y-3 border-t pt-5">
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Extracted
          </p>
          <ConfidenceBadge confidence={item.confidence} />
        </div>
        {headline ? <p className="text-sm font-medium">{headline}</p> : null}
        {rows.length > 0 ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {rows.map((row) => (
              <div key={row.key} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="min-w-0 break-words">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <FlagList flags={item.flags} reviewed={reviewed} />
      </section>
    </PassagePanel>
  );
}
