import { Loader } from "@/components/motion/loader";
import type { Extraction, FieldInfo } from "@/lib/api/extraction-types";
import { lowConfidenceCount } from "@/lib/extraction/review";
import { cn } from "@/lib/utils";

interface QueueListProps {
  queue: Extraction[];
  fields: Map<string, FieldInfo>;
  activeId: number | null;
  pending: Record<number, unknown>;
  onSelect: (id: number) => void;
}

function Reason({ item }: { item: Extraction }) {
  if (item.status === "failed")
    return <span className="font-medium text-destructive">Failed run</span>;
  const low = lowConfidenceCount(item);
  if (low > 0)
    return (
      <span className="text-amber-800 dark:text-amber-300">
        {low} low-confidence {low === 1 ? "item" : "items"}
      </span>
    );
  if (item.status === "not_found") return <span className="text-muted-foreground">Nothing found</span>;
  return <span className="text-muted-foreground">All items high confidence</span>;
}

export function QueueList({ queue, fields, activeId, pending, onSelect }: QueueListProps) {
  return (
    <ul aria-label="Results awaiting review" className="space-y-1.5">
      {queue.map((item) => {
        const active = item.id === activeId;
        const saving = item.id in pending;
        return (
          <li key={item.id}>
            <button
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={() => onSelect(item.id)}
              className={cn(
                "flex w-full flex-col gap-0.5 rounded-xl border bg-card px-3 py-2.5 text-left outline-none transition-colors",
                "hover:border-border-strong hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-cite",
                active && "border-cite/50 bg-cite-soft/60 hover:bg-cite-soft/60",
                saving && "opacity-60",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-medium">{item.document}</span>
                {saving ? (
                  <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Loader variant="ascii-braille" size={12} label="Saving decision" />
                    Saving
                  </span>
                ) : null}
              </span>
              <span className="truncate text-sm font-medium">
                {fields.get(item.field)?.label ?? item.field}
              </span>
              <span className="text-xs">
                <Reason item={item} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
