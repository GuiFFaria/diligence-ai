"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/motion/tooltip";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, type NavItem } from "./nav";
import { Logo } from "@/components/logo";
import { API_MODE } from "@/lib/api/client";
import { useQueueCount } from "@/components/review/queue-provider";
import { ThemeToggle } from "./theme-toggle";

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <Logo size={32} />
      <span
        className={cn(
          "whitespace-nowrap font-mono text-sm font-medium tracking-tight",
          compact && "hidden lg:inline",
        )}
      >
        diligence-ai
      </span>
    </div>
  );
}

const ITEM_BASE =
  "group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring max-md:px-3 md:justify-center lg:justify-start";

/** Waiting-for-review count: a pill beside the label, or a dot on the icon when the sidebar is collapsed. */
function QueueBadge({ className }: { className?: string }) {
  const count = useQueueCount();
  if (!count) return null;
  return (
    <span
      className={cn(
        "grid min-w-5 place-items-center rounded-full bg-amber-500/15 px-1.5 font-mono text-[11px] font-medium tabular-nums text-amber-800 dark:text-amber-300",
        className,
      )}
    >
      <span aria-hidden>{count}</span>
    </span>
  );
}

function QueueDot({ className }: { className?: string }) {
  const count = useQueueCount();
  if (!count) return null;
  return (
    <span
      aria-hidden
      className={cn("absolute -right-1 -top-1 size-2 rounded-full bg-amber-500 ring-2 ring-sidebar", className)}
    />
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  const label = <span className="md:hidden lg:inline">{item.label}</span>;
  const waiting = useQueueCount();
  const accessibleName =
    item.queueCount && waiting ? `${item.label}, ${waiting} awaiting review` : item.label;

  if (item.soon) {
    // aria-disabled (not disabled) keeps it focusable so keyboard users get the tooltip.
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-disabled="true"
            aria-label={`${item.label} (coming soon)`}
            className={cn(ITEM_BASE, "cursor-not-allowed text-muted-foreground/60")}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{item.label}: coming soon</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={accessibleName}
      className={cn(
        ITEM_BASE,
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60",
      )}
    >
      <span className="relative">
        <Icon className={cn("size-4 shrink-0", active && "text-cite")} />
        {item.queueCount ? (
          <QueueDot className="hidden md:block lg:hidden" />
        ) : null}
      </span>
      {label}
      {item.queueCount ? <QueueBadge className="ml-auto md:hidden lg:grid" /> : null}
    </Link>
  );
}

function WorkspaceCard() {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-xl border bg-card p-2.5 md:justify-center md:border-0 md:bg-transparent md:p-0 lg:justify-start lg:border lg:bg-card lg:p-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted font-mono text-xs font-semibold"
      >
        DR
      </span>
      <div className="min-w-0 md:hidden lg:block">
        <p className="truncate text-sm font-medium">Demo data room</p>
        <p className="truncate text-[11px] text-muted-foreground">
          {API_MODE === "mock" ? "Synthetic mock data" : "Connected to live API"}
        </p>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-3 md:flex md:w-16 lg:w-60">
      <div className="flex h-8 items-center md:justify-center lg:justify-start">
        <Brand compact />
      </div>
      <WorkspaceCard />
      <p className="mb-2 mt-7 px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground md:hidden lg:block">
        Workspace
      </p>
      <nav aria-label="Primary" className="flex flex-col gap-0.5 md:mt-7 lg:mt-0">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.href} item={item} active={pathname === item.href} />
        ))}
      </nav>
      <p className="mt-auto px-2.5 text-[11px] leading-relaxed text-muted-foreground md:hidden lg:block">
        Answers come from the provided documents only. Review flagged conflicts
        before relying on them.
      </p>
    </aside>
  );
}

/** Below tablet width the sidebar becomes a compact top bar. */
export function MobileBar() {
  const pathname = usePathname();
  const waiting = useQueueCount();
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-sidebar-border bg-sidebar px-3 md:hidden">
      <Brand />
      <nav aria-label="Primary" className="ml-auto flex items-center gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return item.soon ? (
            <button
              key={item.href}
              type="button"
              aria-disabled="true"
              aria-label={`${item.label} (coming soon)`}
              title={`${item.label}: coming soon`}
              className="grid size-8 cursor-not-allowed place-items-center rounded-lg text-muted-foreground/50 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-4" />
            </button>
          ) : (
            <Link
              key={item.href}
              href={item.href}
              aria-label={
                item.queueCount && waiting ? `${item.label}, ${waiting} awaiting review` : item.label
              }
              aria-current={pathname === item.href ? "page" : undefined}
              className={cn(
                "relative grid size-8 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
                pathname === item.href
                  ? "bg-sidebar-accent text-cite"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60",
              )}
            >
              <Icon className="size-4" />
              {item.queueCount ? <QueueDot /> : null}
            </Link>
          );
        })}
        <ThemeToggle />
      </nav>
    </header>
  );
}
