"use client";

import { ChevronRight, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { API_MODE } from "@/lib/api/client";
import { NAV_ITEMS } from "./nav";
import { ThemeToggle } from "./theme-toggle";

function focusQuestion() {
  document.getElementById("question-input")?.focus();
}

export function TopBar() {
  const pathname = usePathname();
  const current = NAV_ITEMS.find((item) => item.href === pathname)?.label ?? "Ask";
  const onAsk = pathname === "/";
  useEffect(() => {
    // The question box only exists on the Ask page.
    if (!onAsk) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusQuestion();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onAsk]);

  return (
    <div className="hidden h-14 shrink-0 items-center gap-4 border-b px-6 md:flex">
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <li>Workspace</li>
          <ChevronRight aria-hidden className="size-3.5" />
          <li aria-current="page" className="font-medium text-foreground">
            {current}
          </li>
        </ol>
      </nav>
      {onAsk ? (
      <button
        type="button"
        onClick={focusQuestion}
        className="ml-auto flex h-9 w-full max-w-xs items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-cite"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1 text-left">Ask a question…</span>
        <kbd className="rounded border px-1.5 font-mono text-[10px]">Ctrl K</kbd>
      </button>
      ) : null}
      <AnimatedBadge
        className={onAsk ? undefined : "ml-auto"}
        status={API_MODE === "mock" ? "info" : "success"}
        size="sm"
        showIcon={false}
      >
        {API_MODE === "mock" ? "Mock data" : "Live API"}
      </AnimatedBadge>
      <ThemeToggle />
    </div>
  );
}
