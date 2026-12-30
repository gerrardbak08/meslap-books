import { ChevronLeft, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCover } from "@/components/book-cover";
import { BookProgress, StartReading } from "@/components/book-progress";
import { ChapterList } from "@/components/chapter-list";
import { SaveBook } from "@/components/save-book";
import { StatusShade } from "@/components/status-shade";
import { buttonVariants } from "@/components/ui/button";
import { getBook, getCatalog } from "@/lib/books";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getCatalog()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await getBook((await params).slug);
  return { title: book?.title, description: book?.subtitle };
}

export default async function BookPage({ params }: Props) {
  const book = await getBook((await params).slug);
  const first = book?.chapters[0]?.articles[0];
  if (!book || !first) notFound();

  return (
    <>
      <StatusShade surface />
      <main className="mx-auto max-w-app pb-28">
        <div className="bg-surface pt-safe">
          <div className="flex h-bar items-center justify-between px-2">
            <Link href="/" aria-label="서재로" className={buttonVariants({ variant: "ghost", size: "icon" })}>
              <ChevronLeft aria-hidden className="size-7" />
            </Link>
            <Link href="/search" aria-label="검색" className={buttonVariants({ variant: "ghost", size: "icon" })}>
              <Search aria-hidden className="size-6" />
            </Link>
          </div>
          <BookCover slug={book.slug} title="" eager className="mx-auto w-44" />
          <div className="h-6" />
        </div>
        <header className="border-b-8 border-surface px-5 pt-5 pb-5">
          <h1 className="text-2xl leading-snug font-extrabold tracking-tight">{book.title}</h1>
          <p className="mt-1.5 text-muted-foreground">{book.subtitle}</p>
          <p className="text-muted-foreground">박상혁 지음</p>
          <BookProgress slug={book.slug} parts={book.chapters.length} count={book.count} />
          <SaveBook slug={book.slug} />
        </header>
        <ChapterList
          slug={book.slug}
          chapters={book.chapters.map(({ number, title, articles }) => ({
            number,
            title,
            articles: articles.map((article) => ({ id: article.id, title: article.title })),
          }))}
        />
      </main>
      <StartReading slug={book.slug} firstId={first.id} />
    </>
  );
}
