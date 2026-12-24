import type { ReactNode } from "react";
import { BottomNav } from "@/components/bottom-nav";

export function PageShell({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <>
      <main className="mx-auto max-w-app pb-28">
        {title && (
          <header className="pt-safe">
            <h1 className="flex h-bar items-center px-5 text-2xl font-extrabold tracking-tight">{title}</h1>
          </header>
        )}
        {children}
      </main>
      <BottomNav />
    </>
  );
}
