"use client";

import { BookOpen, LibraryBig, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { readingStore } from "@/lib/storage";
import { cn } from "@/lib/utils";

const itemClass = "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium";

export function BottomNav() {
  const pathname = usePathname();
  const last = readingStore.use().last;
  const items = [
    { label: "서재", href: "/", icon: LibraryBig, active: pathname === "/" || pathname.startsWith("/books") },
    { label: "이어 읽기", href: last && `/books/${last.slug}/${last.id}`, icon: BookOpen, active: false },
    { label: "설정", href: "/settings", icon: Settings, active: pathname === "/settings" },
  ];

  return (
    <nav aria-label="주 메뉴" className="fixed inset-x-0 bottom-0 border-t bg-background pb-safe">
      <div className="mx-auto flex max-w-app">
        {items.map(({ label, href, icon: Icon, active }) =>
          href ? (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(itemClass, active ? "text-primary" : "text-muted-foreground")}
            >
              <Icon aria-hidden className="size-6" strokeWidth={active ? 2.25 : 1.75} />
              {label}
            </Link>
          ) : (
            <span key={label} aria-disabled className={cn(itemClass, "text-muted-foreground opacity-50")}>
              <Icon aria-hidden className="size-6" strokeWidth={1.75} />
              {label}
            </span>
          ),
        )}
      </div>
    </nav>
  );
}
