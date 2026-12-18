"use client";

import { ServerCrash } from "lucide-react";
import { Loader } from "@/components/motion/loader";
import { Button } from "@/components/ui/button";
import type { ApiError } from "@/lib/api/errors";

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4 py-2">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader variant="ascii-braille" size={18} label={label} />
        <span>{label}</span>
      </div>
      <div aria-hidden className="space-y-3">
        {[1, 2].map((n) => (
          <div key={n} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
        ))}
      </div>
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const { title, hint } = error.describe();
  return (
    <div
      role="alert"
      className="flex gap-4 rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4"
    >
      <ServerCrash aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="space-y-3">
        <div className="space-y-1">
          <p className="font-medium text-destructive">{title}</p>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}
