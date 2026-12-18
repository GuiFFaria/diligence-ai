import { cn } from "@/lib/utils";

/**
 * diligence-ai mark: a "d" held in citation brackets, `[d]`. Black on light, white on dark: it follows
 * the theme foreground and background. The static copy for the favicon is
 * `src/app/icon.svg`; keep the two in sync.
 */
export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <rect width="32" height="32" rx="9" className="fill-foreground" />
      <g
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-background"
      >
        <path d="M11 8H7.5V24H11" />
        <path d="M21 8H24.5V24H21" />
        <circle cx="15.5" cy="18" r="3" />
        <path d="M18.5 10.5V21" />
      </g>
    </svg>
  );
}
