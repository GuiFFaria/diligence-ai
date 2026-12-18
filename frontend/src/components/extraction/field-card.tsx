import { CircleSlash, Clock, RotateCcw, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/motion/card";
import type { ExtractedItem, Extraction, FieldInfo } from "@/lib/api/extraction-types";
import { lowConfidenceCount } from "@/lib/extraction/review";
import { fieldBody, isPending } from "@/lib/extraction/view";
import { ReviewBadge, StatusChip } from "./badges";
import { ItemView } from "./item-view";

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Quiet trust signal: how many model-proposed items were dropped for lacking a verifiable quote. */
export function DroppedNote({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {plural(count, "unverifiable item")} dropped
    </p>
  );
}

export function NotFoundBody({ label }: { label: string }) {
  return (
    <div className="flex gap-3 rounded-xl border border-dashed bg-muted/30 px-4 py-3">
      <CircleSlash aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="space-y-0.5 text-sm">
        <p className="font-medium">Nothing found for this field</p>
        <p className="text-muted-foreground">
          The filing does not appear to mention {label.toLowerCase()}. That is a valid result, not an error.
        </p>
      </div>
    </div>
  );
}

export function RejectedBody({ note }: { note: string | null }) {
  return (
    <div className="flex gap-3 rounded-xl border border-dashed bg-muted/30 px-4 py-3">
      <XCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="space-y-0.5 text-sm">
        <p className="font-medium">No validated result for this field</p>
        <p className="text-muted-foreground">
          The extracted items were rejected on review, so they are not shown. Re-run the extraction to try again.
        </p>
        {note ? <p className="text-xs text-muted-foreground">Reviewer note: {note}</p> : null}
      </div>
    </div>
  );
}

export function PendingNote() {
  return (
    <p className="flex items-center gap-2 text-xs text-muted-foreground">
      <Clock aria-hidden className="size-3.5 shrink-0" />
      Awaiting review. These items have not been validated yet.
    </p>
  );
}

export function FailedBody({
  warnings,
  rejectedNote,
}: {
  warnings: readonly string[];
  /** Set when the failed run was already rejected in review. */
  rejectedNote?: { note: string | null };
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
      <RotateCcw aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="space-y-1 text-sm">
        <p className="font-medium text-destructive">The extraction failed. Needs re-run.</p>
        <p className="text-muted-foreground">
          The model&apos;s output could not be used, so nothing was extracted for this field.
        </p>
        {warnings.length > 0 ? (
          <ul className="list-disc pl-4 text-xs text-muted-foreground">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
        {rejectedNote ? (
          <p className="text-xs text-muted-foreground">
            Rejected on review{rejectedNote.note ? `: ${rejectedNote.note}` : "."}
          </p>
        ) : null}
      </div>
    </div>
  );
}

interface FieldCardProps {
  field: FieldInfo;
  result: Extraction | undefined;
  onOpen: (item: ExtractedItem, trigger: HTMLElement) => void;
}

export function FieldCard({ field, result, onOpen }: FieldCardProps) {
  const titleId = `field-${field.name}`;
  const body = fieldBody(result);
  const hidden = body === "rejected";
  return (
    <Card aria-labelledby={titleId} role="group">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <CardTitle as="h2" id={titleId} className="text-base">
            {field.label}
          </CardTitle>
          {result && !hidden ? <StatusChip status={result.status} /> : null}
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
            {result && !hidden && lowConfidenceCount(result) > 0 ? (
              <span className="text-xs text-muted-foreground">
                {plural(lowConfidenceCount(result), "low-confidence item")}
              </span>
            ) : null}
            {result ? <ReviewBadge status={result.review_status} /> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {result && body === "items" ? (
          <>
            {isPending(result) ? <PendingNote /> : null}
            <ul className="space-y-3">
              {result.items.map((item, i) => (
                <ItemView
                  key={`${item.section}-${item.page}-${i}`}
                  field={field.name}
                  item={item}
                  index={i}
                  reviewed={!isPending(result)}
                  onOpen={(el) => onOpen(item, el)}
                />
              ))}
            </ul>
          </>
        ) : null}
        {body === "missing" ? (
          <p className="text-sm text-muted-foreground">
            No result for this field yet. It has not been extracted for this document.
          </p>
        ) : null}
        {result && body === "failed" ? (
          <FailedBody
            warnings={result.warnings}
            rejectedNote={result.review_status === "rejected" ? { note: result.review_note } : undefined}
          />
        ) : null}
        {result && body === "rejected" ? <RejectedBody note={result.review_note} /> : null}
        {body === "not_found" ? <NotFoundBody label={field.label} /> : null}
        {result && !hidden ? <DroppedNote count={result.rejected} /> : null}
        {result?.review_note && !hidden && body !== "failed" ? (
          <p className="text-xs text-muted-foreground">
            Reviewer note: <span className="text-foreground/80">{result.review_note}</span>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
