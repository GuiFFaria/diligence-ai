import type { DocumentInfo, DocumentStatus } from "@/lib/api/extraction-types";

const RANK: Record<DocumentStatus, number> = { processing: 0, failed: 1, ready: 2 };

/** Processing first (work in flight), then failed (needs attention), then ready; newest first within each. */
export function sortDocuments(documents: readonly DocumentInfo[]): DocumentInfo[] {
  return [...documents].sort((a, b) => {
    const byStatus = RANK[a.status] - RANK[b.status];
    if (byStatus !== 0) return byStatus;
    const byTime = Date.parse(b.ingested_at) - Date.parse(a.ingested_at);
    if (Number.isFinite(byTime) && byTime !== 0) return byTime;
    return b.id - a.id;
  });
}

/** Human sentences for documents that just left `processing`, for a screen reader live region. */
export function settledAnnouncements(
  before: readonly DocumentInfo[],
  after: readonly DocumentInfo[],
): string[] {
  const was = new Map(before.map((d) => [d.id, d.status]));
  const out: string[] = [];
  for (const doc of after) {
    if (was.get(doc.id) !== "processing") continue;
    if (doc.status === "ready") {
      out.push(`${doc.name} is ready, ${doc.chunks} ${doc.chunks === 1 ? "passage" : "passages"} indexed.`);
    } else if (doc.status === "failed") {
      out.push(`${doc.name} failed to process.${doc.error ? ` ${doc.error}` : ""}`);
    }
  }
  return out;
}
