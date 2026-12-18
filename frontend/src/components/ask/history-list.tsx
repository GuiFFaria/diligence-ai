"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Conversation } from "./conversations";

interface HistoryListProps {
  conversations: Conversation[];
  activeId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function HistoryList({ conversations, activeId, onOpen, onDelete }: HistoryListProps) {
  if (conversations.length === 0) {
    return (
      <p className="py-6 text-sm text-muted-foreground">
        No saved conversations yet. They are kept in this browser.
      </p>
    );
  }
  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <ul className="space-y-2">
      {sorted.map((c) => (
        <li key={c.id} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpen(c.id)}
            aria-current={c.id === activeId ? "true" : undefined}
            className={cn(
              "flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-left outline-none transition-colors",
              "hover:border-border-strong hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-cite",
              c.id === activeId && "border-cite/50 bg-cite-soft/40",
            )}
          >
            <span className="min-w-0 truncate text-sm font-medium">{c.title}</span>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {c.turns.length} {c.turns.length === 1 ? "question" : "questions"} ·{" "}
              {dateFormat.format(c.updatedAt)}
            </span>
          </button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete conversation: ${c.title}`}
            onClick={() => onDelete(c.id)}
          >
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}
