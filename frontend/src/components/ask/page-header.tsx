import { API_MODE } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { AnimatedBadge } from "@/components/motion/animated-badge";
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

export function PageHeader({ turns }: { turns: Turn[] }) {
  const { text, dot } = summarize(turns);
  return (
    <header className="mb-6">
      <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
        <span>ASK</span>
        <span>{turns.length} {turns.length === 1 ? "question" : "questions"}</span>
        <span aria-hidden className={cn("size-1.5 rounded-full", dot)} />
        <span>{text}</span>
        <span className="ml-auto md:hidden">
          <AnimatedBadge status={API_MODE === "mock" ? "info" : "success"} size="sm" showIcon={false}>
            {API_MODE === "mock" ? "Mock data" : "Live API"}
          </AnimatedBadge>
        </span>
      </div>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Ask the data room</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Answers cite the page and section they came from. Conflicts between
        documents are flagged, never smoothed over.
      </p>
    </header>
  );
}
