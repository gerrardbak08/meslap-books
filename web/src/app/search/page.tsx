import type { Metadata } from "next";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { SearchView } from "@/components/search-view";

export const metadata: Metadata = { title: "검색" };

export default function SearchPage() {
  return (
    <PageShell title="검색">
      <Suspense>
        <SearchView />
      </Suspense>
    </PageShell>
  );
}
