import { Library } from "@/components/library";
import { PageShell } from "@/components/page-shell";
import { getCatalog } from "@/lib/books";

export default async function LibraryPage() {
  return (
    <PageShell>
      <Library books={await getCatalog()} />
    </PageShell>
  );
}
