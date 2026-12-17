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
import { ThemeToggle } from "./theme-toggle";

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-cite font-mono text-[13px] font-semibold text-cite-foreground"
      >
        d/
      </span>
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

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  const label = <span className="md:hidden lg:inline">{item.label}</span>;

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
      aria-label={item.label}
      className={cn(
        ITEM_BASE,
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active && "text-cite")} />
      {label}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-3 md:flex md:w-16 lg:w-60">
      <div className="flex h-10 items-center md:justify-center lg:justify-start">
        <Brand compact />
      </div>
      <nav aria-label="Primary" className="mt-6 flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.href} item={item} active={pathname === item.href} />
        ))}
      </nav>
      <div className="mt-auto flex items-center justify-between md:flex-col md:gap-2 lg:flex-row">
        <p className="px-1 text-[11px] text-muted-foreground md:hidden lg:block">
          Due diligence, with receipts.
        </p>
        <ThemeToggle />
      </div>
    </aside>
  );
}

/** Below tablet width the sidebar becomes a compact top bar. */
export function MobileBar() {
  const pathname = usePathname();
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
              aria-label={item.label}
              aria-current={pathname === item.href ? "page" : undefined}
              className="grid size-8 place-items-center rounded-lg bg-sidebar-accent text-cite outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-4" />
            </Link>
          );
        })}
        <ThemeToggle />
      </nav>
    </header>
  );
}
