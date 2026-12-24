"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { readingStore } from "@/lib/storage";
import { cn } from "@/lib/utils";

export function StartReading({ slug, firstId }: { slug: string; firstId: string }) {
  const last = readingStore.use().last;
  const resume = last?.slug === slug;
  return (
    <Link href={`/books/${slug}/${resume ? last.id : firstId}`} className={cn(buttonVariants(), "w-full")}>
      {resume ? "이어 읽기" : "처음부터 읽기"}
    </Link>
  );
}
