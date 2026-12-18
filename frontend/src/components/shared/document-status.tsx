import { AnimatedBadge, type AnimatedBadgeStatus } from "@/components/motion/animated-badge";
import type { DocumentStatus } from "@/lib/api/extraction-types";

const STATUS: Record<DocumentStatus, { status: AnimatedBadgeStatus; label: string }> = {
  processing: { status: "loading", label: "Processing" },
  ready: { status: "success", label: "Ready" },
  failed: { status: "danger", label: "Failed" },
};

export function documentStatusLabel(status: DocumentStatus): string {
  return STATUS[status].label;
}

/** Where a document is in its life. The label and icon carry the meaning; colour only reinforces it. */
export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const { status: tone, label } = STATUS[status];
  return (
    <AnimatedBadge status={tone} size="sm">
      {label}
    </AnimatedBadge>
  );
}

/** A file that is still travelling to the server, or was refused on the way. */
export function UploadBadge({ state, progress }: { state: "uploading" | "rejected"; progress: number | null }) {
  return state === "uploading" ? (
    <AnimatedBadge status="loading" size="sm">
      {progress === null ? "Uploading" : `Uploading ${progress}%`}
    </AnimatedBadge>
  ) : (
    <AnimatedBadge status="danger" size="sm">
      Not uploaded
    </AnimatedBadge>
  );
}
