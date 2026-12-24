"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { readingStore } from "@/lib/storage";

export function ContinueReading() {
  const last = readingStore.use().last;
  if (!last) return null;
  return (
    <Link
      href={`/books/${last.slug}/${last.id}`}
      className="mx-5 mt-4 flex items-center gap-3 rounded-lg bg-surface p-4"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-primary">이어 읽기</span>
        <span className="block truncate font-semibold">{last.title}</span>
        <span className="block truncate text-sm text-muted-foreground">{last.bookTitle}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
