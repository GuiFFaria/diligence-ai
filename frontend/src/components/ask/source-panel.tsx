"use client";

import { PassagePanel } from "@/components/shared/passage-panel";
import type { Citation } from "@/lib/api/types";

interface SourcePanelProps {
  citation: Citation;
  onClose: () => void;
}

/** The Ask screen's source drawer: a citation's retrieved passage. */
export function SourcePanel({ citation, onClose }: SourcePanelProps) {
  return (
    <PassagePanel
      source={{ ...citation, text: citation.snippet }}
      eyebrow="Source"
      passageLabel="Retrieved passage"
      closeLabel="Close source panel"
      badge={
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-cite/25 bg-cite-soft font-sans text-[11px] font-semibold tabular-nums text-cite">
          {citation.index}
        </span>
      }
      onClose={onClose}
    />
  );
}
