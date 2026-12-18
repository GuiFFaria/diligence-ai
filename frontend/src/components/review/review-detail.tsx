import { History, ShieldAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { CardTitle } from "@/components/motion/card";
import { ReviewBadge, StatusChip } from "@/components/extraction/badges";
import { DroppedNote, FailedBody, NotFoundBody } from "@/components/extraction/field-card";
import { ItemView } from "@/components/extraction/item-view";
import type { Extraction, FieldInfo } from "@/lib/api/extraction-types";
import { formatWhen } from "@/lib/extraction/format";
import { latestHistory, type ReviewFailure } from "@/lib/extraction/review";
import { failureMessage } from "@/lib/extraction/review";
import { cn } from "@/lib/utils";
import { reviewLabel } from "@/components/extraction/badges";

export interface Notice {
  failure: ReviewFailure;
  detail: string;
}

export function FailureBanner({ notice }: { notice: Notice }) {
  const { title, hint } = failureMessage(notice.failure, notice.detail);
  // A stale or already-reviewed result is a prompt to look again; the rest are errors.
  const soft = notice.failure === "stale" || notice.failure === "already-reviewed";
  const Icon = soft ? TriangleAlert : ShieldAlert;
  return (
    <div
      role="alert"
      className={cn(
        "flex gap-3 rounded-xl border px-4 py-3",
        soft
          ? "border-amber-500/40 bg-amber-500/[0.06]"
          : "border-destructive/30 bg-destructive/5",
      )}
    >
      <Icon
        aria-hidden
        className={cn("mt-0.5 size-4 shrink-0", soft ? "text-amber-700 dark:text-amber-300" : "text-destructive")}
      />
      <div className="space-y-0.5 text-sm">
        <p className={cn("font-medium", !soft && "text-destructive")}>{title}</p>
        <p className="text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

/** Earlier decisions that a re-extraction superseded, shown as a small note. */
export function PreviousReview({ history }: { history: Extraction["review_history"] }) {
  const last = latestHistory(history);
  if (!last) return null;
  const status = last.review_status;
  const known = status === "accepted" || status === "rejected" || status === "auto_accepted";
  return (
    <div className="flex gap-3 rounded-xl border bg-muted/30 px-4 py-3 text-sm">
      <History aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 space-y-0.5">
        <p>
          <span className="font-medium">Previous review:</span>{" "}
          {known ? reviewLabel(status).toLowerCase() : (status ?? "decided")}
          {last.superseded_at ? `, replaced by a re-extraction on ${formatWhen(last.superseded_at)}` : ""}
          {history.length > 1 ? ` (${history.length - 1} earlier)` : ""}
        </p>
        {last.review_note ? (
          <p className="break-words text-muted-foreground">“{last.review_note}”</p>
        ) : null}
      </div>
    </div>
  );
}

interface ReviewDetailProps {
  result: Extraction;
  field: FieldInfo | undefined;
  notice: Notice | null;
  /** The decision form, rendered below the items. */
  children: ReactNode;
}

export function ReviewDetail({ result, field, notice, children }: ReviewDetailProps) {
  const label = field?.label ?? result.field;
  return (
    <article aria-labelledby="review-title" className="flex min-h-full flex-col">
      <div className="flex-1 space-y-4">
        <header className="space-y-2">
          <p className="font-mono text-xs text-muted-foreground">{result.document}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <CardTitle as="h2" id="review-title" className="text-lg">
              {label}
            </CardTitle>
            <StatusChip status={result.status} />
            <ReviewBadge status={result.review_status} />
          </div>
          <p className="text-xs text-muted-foreground">
            Extracted {formatWhen(result.extracted_at)}
          </p>
        </header>

        {notice ? <FailureBanner notice={notice} /> : null}
        <PreviousReview history={result.review_history} />

        {result.warnings.length > 0 && result.status !== "failed" ? (
          <ul className="space-y-1 text-sm text-muted-foreground">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}

        {result.status === "failed" ? (
          <FailedBody warnings={result.warnings} />
        ) : result.status === "not_found" || result.items.length === 0 ? (
          <NotFoundBody label={label} />
        ) : (
          <ul className="space-y-3">
            {result.items.map((item, i) => (
              <ItemView key={`${item.section}-${item.page}-${i}`} field={result.field} item={item} />
            ))}
          </ul>
        )}
        <DroppedNote count={result.rejected} />
      </div>
      {children}
    </article>
  );
}
