"use client";

import { Highlighter, LibraryBig, Search, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { label: "서재", href: "/", icon: LibraryBig },
  { label: "검색", href: "/search", icon: Search },
  { label: "내 기록", href: "/records", icon: Highlighter },
  { label: "설정", href: "/settings", icon: Settings },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="주 메뉴" className="fixed inset-x-0 bottom-0 border-t bg-background pb-safe">
      <div className="mx-auto flex max-w-app">
        {ITEMS.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs",
                active ? "font-bold" : "font-medium text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-6" strokeWidth={active ? 2.25 : 1.75} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
