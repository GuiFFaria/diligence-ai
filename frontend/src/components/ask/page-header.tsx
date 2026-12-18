import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { API_MODE } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import type { Turn } from "./types";

function summarize(turns: Turn[]): { text: string; dot: string } {
  if (turns.length === 0) return { text: "Ready", dot: "bg-muted-foreground/50" };
  if (turns.some((t) => t.status === "pending" || t.status === "streaming"))
    return { text: "Working", dot: "bg-cite animate-pulse" };
  const review = turns.filter(
    (t) => t.response && (t.response.conflicts.length > 0 || t.response.warnings.length > 0),
  ).length;
  if (review > 0) return { text: `${review} to review`, dot: "bg-amber-500" };
  return { text: "All answered", dot: "bg-emerald-500" };
}

interface PageHeaderProps {
  turns: Turn[];
  canStartNew: boolean;
  onNew: () => void;
}

export function PageHeader({ turns, canStartNew, onNew }: PageHeaderProps) {
  const { text, dot } = summarize(turns);
  return (
    <header className="mb-4 flex items-center gap-3">
      <h1 className="text-xl font-semibold tracking-tight">Ask the data room</h1>
      <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
        <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />
        <span>{text}</span>
      </div>
      <Button variant="outline" size="sm" className="ml-auto" disabled={!canStartNew} onClick={onNew}>
        <Plus data-icon="inline-start" />
        New conversation
      </Button>
      <span className="md:hidden">
        <AnimatedBadge status={API_MODE === "mock" ? "info" : "success"} size="sm" showIcon={false}>
          {API_MODE === "mock" ? "Mock data" : "Live API"}
        </AnimatedBadge>
      </span>
    </header>
  );
}
