import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChapterList } from "@/components/chapter-list";
import { CoverArt } from "@/components/cover-art";
import { PageShell } from "@/components/page-shell";
import { StartReading } from "@/components/start-reading";
import { getBook, getCatalog } from "@/lib/books";
import { shelfKind } from "@/lib/shelves";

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
    <PageShell>
      <header
        data-shelf={shelfKind(book.series)}
        className="relative overflow-hidden bg-cover pt-safe text-cover-foreground"
      >
        <CoverArt
          motif={book.motif}
          className="absolute right-0 bottom-0 h-72 w-48 text-cover-shape"
        />
        <div className="relative">
          <div className="flex h-bar items-center px-2">
            <Link
              href="/"
              aria-label="서재로"
              className="flex size-11 items-center justify-center rounded-lg focus-visible:outline-cover-foreground"
            >
              <ChevronLeft aria-hidden className="size-6" />
            </Link>
          </div>
          <div className="px-5 pt-2 pb-6">
            <h1 className="max-w-72 font-book text-3xl leading-tight font-bold text-balance">{book.title}</h1>
            <p className="mt-3 max-w-60">{book.subtitle}</p>
            <p className="mt-1">박상혁 목사</p>
            <StartReading slug={book.slug} firstId={first.id} />
          </div>
        </div>
      </header>
      <ChapterList
        slug={book.slug}
        chapters={book.chapters.map(({ number, title, articles }) => ({
          number,
          title,
          articles: articles.map((article) => ({ id: article.id, title: article.title })),
        }))}
      />
    </PageShell>
  );
}
