import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCover } from "@/components/book-cover";
import { ChapterList } from "@/components/chapter-list";
import { PageShell } from "@/components/page-shell";
import { StartReading } from "@/components/start-reading";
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
    <PageShell>
      <div className="flex h-bar items-center px-2">
        <Link href="/" aria-label="서재로" className={buttonVariants({ variant: "ghost", size: "icon" })}>
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      </div>
      <header className="flex items-start gap-4 px-5 pb-5">
        <BookCover series={book.series} motif={book.motif} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{book.series}</p>
          <h1 className="text-xl font-bold">{book.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{book.subtitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">박상혁 목사</p>
        </div>
      </header>
      <div className="border-b px-5 pb-5">
        <StartReading slug={book.slug} firstId={first.id} />
      </div>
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
