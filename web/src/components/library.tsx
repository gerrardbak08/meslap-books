"use client";

import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { BookCover } from "@/components/book-cover";
import { buttonVariants } from "@/components/ui/button";
import type { BookMeta } from "@/lib/books";
import { groupByShelf } from "@/lib/shelves";
import { readingStore } from "@/lib/storage";

function Progress({ done, count }: { done: number; count: number }) {
  if (done >= count) {
    return (
      <span className="flex items-center gap-1 font-semibold text-primary">
        <CircleCheck aria-hidden className="size-4" />
        완독
      </span>
    );
  }
  return done > 0 ? `${count}편 중 ${done}편 읽음` : `${count}편`;
}

export function Library({ books }: { books: BookMeta[] }) {
  const { last, finished } = readingStore.use();
  const current = books.find((book) => book.slug === last?.slug) ?? books[0];
  if (!current) return null;
  const resume = last?.slug === current.slug ? last : null;

  return (
    <>
      <section aria-label={resume ? "읽던 책" : "첫 책"} className="bg-surface pt-safe">
        <div className="flex items-end gap-5 px-5 py-6">
          <BookCover {...current} className="w-36 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col self-stretch">
            <p className="text-sm font-semibold text-primary">{resume ? "읽던 곳" : "처음이라면 이 책부터"}</p>
            <p className="mt-2 line-clamp-4 font-book text-lg leading-snug font-bold">
              {resume ? resume.title : current.subtitle}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              <Progress done={finished[current.slug]?.length ?? 0} count={current.count} />
            </p>
            <Link
              href={resume ? `/books/${resume.slug}/${resume.id}` : `/books/${current.slug}`}
              className={buttonVariants({ className: "mt-auto w-full" })}
            >
              {resume ? "이어 읽기" : "책 펼치기"}
            </Link>
          </div>
        </div>
      </section>

      <h1 className="sr-only">서재</h1>
      {groupByShelf(books).map((shelf) => (
        <section key={shelf.kind} className="px-5 pt-8">
          <h2 className="mb-3 text-xl font-bold">{shelf.title}</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4">
            {shelf.books.map((book) => (
              <li key={book.slug}>
                <Link href={`/books/${book.slug}`} className="block active:opacity-80">
                  <BookCover {...book} />
                  <span className="mt-1.5 block text-sm text-muted-foreground">
                    <Progress done={finished[book.slug]?.length ?? 0} count={book.count} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
