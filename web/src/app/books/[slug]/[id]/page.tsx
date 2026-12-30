import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/article-body";
import { ArticleTitle } from "@/components/article-title";
import { Reader } from "@/components/reader";
import { getBook, getBooks } from "@/lib/books";
import { partsOf } from "@/lib/parts";

type Props = { params: Promise<{ slug: string; id: string }> };

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getBooks()).flatMap((book) =>
    book.chapters.flatMap((chapter) => chapter.articles.map(({ id }) => ({ slug: book.slug, id }))),
  );
}

async function findArticle(params: Props["params"]) {
  const { slug, id } = await params;
  const book = await getBook(slug);
  if (!book) return null;
  const all = book.chapters.flatMap((chapter) => chapter.articles.map((article) => ({ chapter, article })));
  const index = all.findIndex(({ article }) => article.id === id);
  const found = all[index];
  if (!found) return null;
  return { ...found, book, prevId: all[index - 1]?.article.id, nextId: all[index + 1]?.article.id };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await findArticle(params))?.article.title };
}

export default async function ArticlePage({ params }: Props) {
  const found = await findArticle(params);
  if (!found) notFound();
  const { book, chapter, article, prevId, nextId } = found;

  return (
    <Reader
      key={article.id}
      slug={book.slug}
      bookTitle={book.title}
      id={article.id}
      title={article.title}
      part={partsOf(book.chapters)[book.chapters.indexOf(chapter)]!}
      prevId={prevId}
      nextId={nextId}
    >
      <header className="opening">
        <ArticleTitle title={article.title} />
      </header>
      <ArticleBody slug={book.slug} articleId={article.id} blocks={article.blocks} />
      <footer data-unit="end" className="border-t pt-4 font-sans text-sm text-muted-foreground">
        <p>
          <time dateTime={article.date.replaceAll(".", "-")}>{article.date}</time>{" "}
          <a href={article.url} target="_blank" rel="noreferrer" className="underline">
            블로그 원문
          </a>
        </p>
        <p>
          인용 성경 본문의 저작권은 각 번역본 저작권자에게 있습니다. 개역개정 © 대한성서공회 등.
        </p>
      </footer>
    </Reader>
  );
}
