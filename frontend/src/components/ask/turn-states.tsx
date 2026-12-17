"use client";

import { SearchX, ServerCrash } from "lucide-react";
import { useEffect, useState } from "react";
import { Loader } from "@/components/motion/loader";
import { Button } from "@/components/ui/button";
import type { ApiError } from "@/lib/api/errors";

export function PendingState() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader variant="ascii-braille" size={18} label="Preparing answer" />
        <span>
          Searching the data room and drafting an answer
          <span className="tabular-nums"> · {seconds}s</span>
        </span>
      </div>
      <div aria-hidden className="space-y-2.5">
        {[100, 92, 64].map((w) => (
          <div
            key={w}
            style={{ width: `${w}%` }}
            className="h-3.5 animate-pulse rounded-md bg-muted"
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Answers usually take 10 to 45 seconds.
      </p>
    </div>
  );
}

export function NotFoundState({ text }: { text: string }) {
  return (
    <div className="flex gap-4 rounded-xl border border-dashed bg-muted/30 px-5 py-4">
      <SearchX aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">Not found in the provided documents</p>
        <p className="text-sm text-muted-foreground">{text}</p>
        <p className="text-sm text-muted-foreground">
          Try rephrasing, or check that the relevant filing is in the data room.
        </p>
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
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
