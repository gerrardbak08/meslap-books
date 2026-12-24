import Link from "next/link";
import { BookCover } from "@/components/book-cover";
import { BookProgress } from "@/components/book-progress";
import { ContinueReading } from "@/components/continue-reading";
import { PageShell } from "@/components/page-shell";
import { getCatalog } from "@/lib/books";
import { groupByShelf } from "@/lib/shelves";

export default async function LibraryPage() {
  const shelves = groupByShelf(await getCatalog());
  return (
    <PageShell>
      <h1 className="px-5 pt-5 text-2xl font-bold">서재</h1>
      <ContinueReading />
      {shelves.map((shelf) => (
        <section key={shelf.kind} className="pt-6">
          <h2 className="px-5 pb-1 text-sm font-semibold text-muted-foreground">{shelf.title}</h2>
          <ul>
            {shelf.books.map((book) => (
              <li key={book.slug} className="border-b last:border-b-0">
                <Link href={`/books/${book.slug}`} className="flex items-center gap-4 px-5 py-3 active:bg-surface">
                  <BookCover series={book.series} motif={book.motif} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{book.title}</span>
                    <span className="block text-sm text-muted-foreground">{book.subtitle}</span>
                  </span>
                  <span className="shrink-0">
                    <BookProgress slug={book.slug} count={book.count} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </PageShell>
  );
}
