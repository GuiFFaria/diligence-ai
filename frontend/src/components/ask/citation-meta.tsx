import type { Citation } from "@/lib/api/types";

export function pageLabel(page: Citation["page"]): string {
  return page === null ? "No page number" : `Page ${page}`;
}

/** "document · section · p. N" on one line, for lists. */
export function CitationMeta({ citation }: { citation: Citation }) {
  return (
    <span className="min-w-0 text-left">
      <span className="block truncate font-mono text-xs font-medium">
        {citation.document}
      </span>
      <span className="block truncate text-xs text-muted-foreground">
        {citation.section}
        {citation.page !== null ? ` · p. ${citation.page}` : ""}
      </span>
    </span>
  );
}
