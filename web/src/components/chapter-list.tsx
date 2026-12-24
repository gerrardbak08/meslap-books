"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { readingStore } from "@/lib/storage";

type Chapter = { number: string; title: string; articles: { id: string; title: string }[] };

export function ChapterList({ slug, chapters }: { slug: string; chapters: Chapter[] }) {
  const { finished, last } = readingStore.use();
  const done = new Set(finished[slug]);
  const lastId = last?.slug === slug ? last.id : undefined;
  const openIndex = Math.max(0, chapters.findIndex((c) => c.articles.some((a) => a.id === lastId)));

  return chapters.map((chapter, index) => (
    <details key={chapter.number} open={index === openIndex} className="group border-b">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span className="w-8 shrink-0 font-mono text-sm text-primary">{chapter.number}</span>
        <span className="flex-1 font-semibold">{chapter.title}</span>
        <span className="shrink-0 text-sm text-muted-foreground">
          <span className="font-mono">{chapter.articles.length}</span>편
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
      </summary>
      <ol className="pb-2">
        {chapter.articles.map((article) => (
          <li key={article.id}>
            <Link
              href={`/books/${slug}/${article.id}`}
              className="flex min-h-12 items-center gap-3 py-2 pr-5 pl-16 active:bg-surface"
            >
              <span className="flex-1">{article.title}</span>
              {article.id === lastId ? (
                <span className="shrink-0 text-sm font-semibold text-primary">읽는 중</span>
              ) : done.has(article.id) ? (
                <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                  <Check aria-hidden className="size-4" />
                  읽음
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ol>
    </details>
  ));
}
