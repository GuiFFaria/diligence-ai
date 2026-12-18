import { Check, CircleSlash, Sparkles, TriangleAlert } from "lucide-react";
import { AnimatedBadge, type AnimatedBadgeStatus } from "@/components/motion/animated-badge";
import type {
  Confidence,
  ExtractionStatus,
  ReviewStatus,
} from "@/lib/api/extraction-types";
import { cn } from "@/lib/utils";

const REVIEW: Record<ReviewStatus, { status: AnimatedBadgeStatus; label: string; auto?: boolean }> = {
  needs_review: { status: "warning", label: "Needs review" },
  auto_accepted: { status: "success", label: "Auto-accepted", auto: true },
  accepted: { status: "success", label: "Accepted" },
  rejected: { status: "danger", label: "Rejected" },
};

export function reviewLabel(status: ReviewStatus): string {
  return REVIEW[status].label;
}

/** Review state. Label and icon carry the meaning, colour only reinforces it. */
export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const { status: tone, label, auto } = REVIEW[status];
  return (
    <AnimatedBadge
      status={tone}
      size="sm"
      icon={auto ? <Sparkles aria-hidden className="size-3" /> : undefined}
    >
      {label}
    </AnimatedBadge>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return (
    <AnimatedBadge
      status={confidence === "high" ? "success" : "warning"}
      size="sm"
      showIcon={confidence === "low"}
    >
      {confidence === "high" ? "High confidence" : "Low confidence"}
    </AnimatedBadge>
  );
}

const STATUS: Record<
  ExtractionStatus,
  { label: string; icon: typeof Check; tone: string }
> = {
  found: { label: "Found", icon: Check, tone: "text-emerald-700 dark:text-emerald-400" },
  not_found: { label: "Not found", icon: CircleSlash, tone: "text-muted-foreground" },
  failed: { label: "Failed", icon: TriangleAlert, tone: "text-destructive" },
};

export function statusLabel(status: ExtractionStatus): string {
  return STATUS[status].label;
}

/** Whether the model found the field: found, not found (calm), or the run failed. */
export function StatusChip({ status, className }: { status: ExtractionStatus; className?: string }) {
  const { label, icon: Icon, tone } = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", tone, className)}>
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
