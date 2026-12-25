import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { RecordsView } from "@/components/records-view";

export const metadata: Metadata = { title: "내 기록" };

export default function RecordsPage() {
  return (
    <PageShell title="내 기록">
      <RecordsView />
    </PageShell>
  );
}
