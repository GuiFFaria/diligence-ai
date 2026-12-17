import type { ReactNode } from "react";
import { MobileBar, Sidebar } from "./sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <MobileBar />
      <Sidebar />
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
    </div>
  );
}
