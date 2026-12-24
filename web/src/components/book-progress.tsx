"use client";

import { CircleCheck } from "lucide-react";
import { readingStore } from "@/lib/storage";

export function BookProgress({ slug, count }: { slug: string; count: number }) {
  const done = readingStore.use().finished[slug]?.length ?? 0;
  if (done >= count) {
    return (
      <span className="flex items-center gap-1 text-sm font-semibold text-primary">
        <CircleCheck aria-hidden className="size-4" />
        완독
      </span>
    );
  }
  return (
    <span className="text-sm text-muted-foreground">
      <span className="font-mono">{done > 0 ? `${done}/${count}` : count}</span>편
    </span>
  );
}
