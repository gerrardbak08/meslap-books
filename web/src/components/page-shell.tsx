import type { ReactNode } from "react";
import { BottomNav } from "@/components/bottom-nav";

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="mx-auto max-w-app pb-28">{children}</main>
      <BottomNav />
    </>
  );
}
