"use client";

import { CircleCheck, Search } from "lucide-react";
import Link from "next/link";
import { BookCover } from "@/components/book-cover";
import { PartProgress } from "@/components/part-progress";
import { ProgressBar } from "@/components/progress-bar";
import { buttonVariants } from "@/components/ui/button";
import type { BookMeta } from "@/lib/books";
import { placeIn, type Part } from "@/lib/parts";
import { groupByShelf } from "@/lib/shelves";
import { readingStore } from "@/lib/storage";

type Parts = Record<string, Part[]>;

function CurrentBook({ books, parts }: { books: BookMeta[]; parts: Parts }) {
  const { last, finished } = readingStore.use();
  const book = books.find(({ slug }) => slug === last?.slug) ?? books[0];
  if (!book) return null;
  const resume = last?.slug === book.slug ? last : null;
  const done = finished[book.slug]?.length ?? 0;
  const percent = Math.round((done / book.count) * 100);
  const place = resume && placeIn(parts[book.slug] ?? [], resume.id);

  return (
    <section aria-label={resume ? "읽던 책" : "첫 책"} className="flex gap-4.5 px-5 pt-3 pb-7">
      <BookCover slug={book.slug} title="" eager className="w-32 self-start" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm text-muted-foreground">{resume ? "읽던 책" : "처음이라면 이 책부터"}</p>
        <h2 className="mt-1.5 line-clamp-3 text-xl leading-snug font-bold tracking-tight">{book.title}</h2>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{resume ? resume.title : book.subtitle}</p>
        <div className="mt-auto pt-3">
          {place ? (
            <>
              <p className="mb-2 text-sm font-semibold">{place.label}</p>
              <PartProgress ids={place.part.ids} finished={finished[book.slug] ?? []} current={resume.id} />
            </>
          ) : (
            <>
              <p className="mb-2 flex justify-between text-sm text-muted-foreground">
                <span>{done > 0 ? `${book.count}편 중 ${done}편` : `${book.count}편`}</span>
                {done > 0 && <span className="font-bold text-accent">{percent}%</span>}
              </p>
              <div className="flex">
                <ProgressBar percent={percent} />
              </div>
            </>
          )}
          <Link
            href={resume ? `/books/${resume.slug}/${resume.id}` : `/books/${book.slug}`}
            className={buttonVariants({ className: "mt-4 w-full" })}
          >
            {resume ? "이어 읽기" : "책 펼치기"}
          </Link>
        </div>
      </div>
    </section>
  );
}

function Shelf({ title, books }: { title: string; books: BookMeta[] }) {
  const { finished } = readingStore.use();
  return (
    <section className="pb-7">
      <h2 className="mb-3 flex items-baseline gap-2 px-5 text-xl font-bold tracking-tight">
        {title}
        <span className="text-sm font-normal tracking-normal text-muted-foreground">{books.length}권</span>
      </h2>
      <ul className="shelf-row flex gap-3 overflow-x-auto px-5 pb-2">
        {books.map((book) => (
          <li key={book.slug} className="w-33.5 shrink-0">
            <Link href={`/books/${book.slug}`} className="block active:opacity-80">
              <BookCover slug={book.slug} title={book.title} className="w-full" />
              {(finished[book.slug]?.length ?? 0) >= book.count && (
                <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-accent">
                  <CircleCheck aria-hidden className="size-4" />
                  다 읽음
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Library({ books, parts }: { books: BookMeta[]; parts: Parts }) {
  return (
    <>
      <header className="pt-safe">
        <div className="flex h-bar items-center justify-between pr-2 pl-5">
          <h1 className="text-2xl font-extrabold tracking-tight">서재</h1>
          <Link href="/search" aria-label="검색" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <Search aria-hidden className="size-6" />
          </Link>
        </div>
      </header>
      <CurrentBook books={books} parts={parts} />
      {groupByShelf(books).map((shelf) => (
        <Shelf key={shelf.title} {...shelf} />
      ))}
    </>
  );
}
