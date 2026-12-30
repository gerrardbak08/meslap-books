import { Library } from "@/components/library";
import { PageShell } from "@/components/page-shell";
import { getBooks, getCatalog } from "@/lib/books";
import { partsOf } from "@/lib/parts";

export default async function LibraryPage() {
  const parts = Object.fromEntries((await getBooks()).map(({ slug, chapters }) => [slug, partsOf(chapters)]));
  return (
    <PageShell>
      <Library books={await getCatalog()} parts={parts} />
    </PageShell>
  );
}
