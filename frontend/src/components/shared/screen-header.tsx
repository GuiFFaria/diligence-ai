import type { ReactNode } from "react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { API_MODE } from "@/lib/api/client";

interface ScreenHeaderProps {
  title: string;
  description?: ReactNode;
  /** Controls on the right (a picker, a count). */
  children?: ReactNode;
}

export function ScreenHeader({ title, description, children }: ScreenHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <span className="md:hidden">
            <AnimatedBadge status={API_MODE === "mock" ? "info" : "success"} size="sm" showIcon={false}>
              {API_MODE === "mock" ? "Mock data" : "Live API"}
            </AnimatedBadge>
          </span>
        </div>
        {description ? (
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </header>
  );
}
