"use client";

import { BookOpen, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { splitTitle } from "@/lib/parts";
import { readingStore } from "@/lib/storage";
import { cn } from "@/lib/utils";

type Chapter = { number: string; title: string; articles: { id: string; title: string }[] };

export function ChapterList({ slug, chapters }: { slug: string; chapters: Chapter[] }) {
  const { finished, places } = readingStore.use();
  const done = new Set(finished[slug]);
  const lastId = places[slug]?.id;
  const openIndex = Math.max(0, chapters.findIndex((c) => c.articles.some((a) => a.id === lastId)));

  return chapters.map((chapter, index) => {
    const { main, sub } = splitTitle(chapter.title);
    const count = chapter.articles.length;
    const read = chapter.articles.filter(({ id }) => done.has(id)).length;
    return (
      <details key={chapter.number} open={index === openIndex} className="group border-b px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex flex-1 items-baseline leading-snug font-bold">
            <span className="w-11 shrink-0">{index + 1}부</span>
            <span>
              {main}
              {sub && <span className="mt-0.5 block text-sm font-normal text-muted-foreground">{sub}</span>}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
            {read === count && <Check aria-hidden className="size-4" />}
            {read === count ? "다 읽음" : read > 0 ? `${count}편 중 ${read}편 읽음` : `${count}편`}
          </span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground group-open:rotate-180" />
        </summary>
        <ol className="pb-2">
          {chapter.articles.map((article) => {
            const reading = article.id === lastId;
            return (
              <li key={article.id} className="border-t">
                <Link
                  href={`/books/${slug}/${article.id}`}
                  className={cn("flex min-h-13 items-center gap-3 py-2.5 active:bg-surface", reading && "font-bold")}
                >
                  <span className="flex-1">{article.title}</span>
                  {reading ? (
                    <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-accent">
                      <BookOpen aria-hidden className="size-4" />
                      읽는 중
                    </span>
                  ) : (
                    done.has(article.id) && (
                      <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
                        <Check aria-hidden className="size-4" />
                        다 읽음
                      </span>
                    )
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </details>
    );
  });
}
