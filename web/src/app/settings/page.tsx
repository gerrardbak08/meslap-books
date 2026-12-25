import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReadingSettings } from "@/components/reading-settings";
import { SavedBooks } from "@/components/save-book";
import { getCatalog } from "@/lib/books";
import { IN_APP } from "@/lib/target";

export const metadata: Metadata = { title: "설정" };

const MORE = [
  { href: "/settings/about", label: "소개" },
  { href: "/settings/policy", label: "약관·정책" },
];

export default async function SettingsPage() {
  const books = (await getCatalog()).map(({ slug, title }) => ({ slug, title }));
  return (
    <PageShell title="설정">
      <div className="px-5 pt-3">
        <ReadingSettings />
        <SavedBooks books={books} />
        <p className="mt-8 text-sm text-muted-foreground">
          {IN_APP
            ? "읽은 곳, 형광펜, 메모, 책갈피, 설정은 이 아이폰에만 저장됩니다. 앱을 지우면 함께 지워집니다."
            : "읽은 곳, 형광펜, 메모, 책갈피, 설정은 이 기기에만 저장됩니다. 아이폰 사파리는 일주일쯤 열지 않은 사이트의 기록을 지울 수 있습니다. 공유 버튼에서 “홈 화면에 추가”를 누르고, 그 아이콘으로 열어 쓰세요."}
        </p>
        <nav aria-label="앱 정보" className="mt-8 border-b">
          {MORE.map(({ href, label }) => (
            <Link key={href} href={href} className="flex min-h-13 items-center gap-3 border-t py-2.5 active:bg-surface">
              <span className="flex-1">{label}</span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </nav>
      </div>
    </PageShell>
  );
}
