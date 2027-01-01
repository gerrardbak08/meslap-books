"use client";

import Link from "next/link";
import { ProgressBar } from "@/components/progress-bar";
import { buttonVariants } from "@/components/ui/button";
import { readingStore } from "@/lib/storage";

export function BookProgress({ slug, parts, count }: { slug: string; parts: number; count: number }) {
  const done = readingStore.use().finished[slug]?.length ?? 0;
  if (done === 0) return <p className="mt-4 text-sm text-muted-foreground">모두 {parts}부 {count}편</p>;
  const percent = Math.round((done / count) * 100);
  return (
    <div className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
      <span>
        {count}편 중 {done}편 읽음
      </span>
      <ProgressBar percent={percent} />
      <span className="font-bold text-accent">{percent}%</span>
    </div>
  );
}

export function StartReading({ slug, firstId }: { slug: string; firstId: string }) {
  const place = readingStore.use().places[slug];
  return (
    <div className="fixed inset-x-0 bottom-0 border-t bg-background pb-safe">
      <div className="mx-auto max-w-app px-5 py-2.5">
        <Link href={`/books/${slug}/${place?.id ?? firstId}`} className={buttonVariants({ className: "w-full" })}>
          {place ? "이어 읽기" : "처음부터 읽기"}
        </Link>
      </div>
    </div>
  );
}
