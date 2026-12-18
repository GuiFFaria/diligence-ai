import { Maximize2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExtractedItem } from "@/lib/api/extraction-types";
import { summarizeItem } from "@/lib/extraction/data";
import { flagTexts } from "@/lib/extraction/flags";
import { cn } from "@/lib/utils";
import { ConfidenceBadge } from "./badges";

export function ItemMeta({ item }: { item: Pick<ExtractedItem, "document" | "section" | "page"> }) {
  return (
    <p className="min-w-0 text-xs text-muted-foreground">
      <span className="font-mono font-medium text-foreground/80">{item.document}</span>
      {item.section ? ` · ${item.section}` : ""}
      {item.page !== null ? ` · p. ${item.page}` : ""}
    </p>
  );
}

/** Plain-language reasons a low-confidence item needs a closer look. */
export function FlagList({
  flags,
  className,
  reviewed = false,
}: {
  flags: readonly string[];
  className?: string;
  /** A person already checked this result, so the flags read as a note, not a warning. */
  reviewed?: boolean;
}) {
  const texts = flagTexts(flags);
  if (texts.length === 0) return null;
  return (
    <ul className={cn("space-y-1.5", className)} aria-label="Why this needs a closer look">
      {texts.map((text) => (
        <li
          key={text}
          className={cn(
            "flex gap-2 text-[13px] leading-snug",
            reviewed ? "text-muted-foreground" : "text-amber-800 dark:text-amber-300",
          )}
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

interface ItemViewProps {
  field: string;
  item: ExtractedItem;
  /** Shorten the quote and offer the context panel. Without it the quote is shown in full. */
  onOpen?: (trigger: HTMLElement) => void;
  index?: number;
  /** The result was accepted (by a person or automatically): low confidence is shown calmly. */
  reviewed?: boolean;
}

export function ItemView({ field, item, onOpen, index, reviewed = false }: ItemViewProps) {
  const { headline, rows } = summarizeItem(field, item.data);
  const low = item.confidence === "low" && !reviewed;
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-4",
        low && "border-amber-500/40 bg-amber-500/[0.03]",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[0.95rem] font-medium leading-snug">
          {headline ?? <span className="text-muted-foreground">No summary given</span>}
        </p>
        <ConfidenceBadge confidence={item.confidence} />
      </div>

      {rows.length > 0 ? (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {rows.map((row) => (
            <div key={row.key} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="min-w-0 break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <figure className="mt-3">
        <blockquote
          className={cn(
            "border-l-2 pl-3 font-serif text-[0.95rem] leading-relaxed",
            low ? "border-amber-500/60" : "border-cite",
            onOpen && "line-clamp-3",
          )}
        >
          “{item.quote}”
        </blockquote>
        <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <ItemMeta item={item} />
          {onOpen ? (
            <Button
              variant="ghost"
              size="xs"
              aria-haspopup="dialog"
              aria-label={`Open quote in context${index !== undefined ? ` for item ${index + 1}` : ""}`}
              onClick={(e) => onOpen(e.currentTarget)}
            >
              <Maximize2 data-icon="inline-start" />
              In context
            </Button>
          ) : null}
        </figcaption>
      </figure>

      {item.confidence === "low" ? (
        <FlagList
          flags={item.flags}
          reviewed={reviewed}
          className={cn("mt-3 border-t pt-3", low ? "border-amber-500/20" : "border-border")}
        />
      ) : null}
    </li>
  );
}
