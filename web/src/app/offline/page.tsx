import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "인터넷 연결 없음" };

export default function OfflinePage() {
  return (
    <PageShell>
      <div className="pt-safe">
        <div className="px-5 pt-16 text-center">
          <h1 className="text-xl font-bold">인터넷에 연결되어 있지 않습니다</h1>
          <p className="mt-2 text-muted-foreground">이 화면은 기기에 저장되지 않았습니다. 저장한 책은 지금도 읽을 수 있습니다.</p>
          {/* 끊긴 상태에서도 저장본이 열리도록 문서를 새로 연다. */}
          <a href="" className={buttonVariants({ variant: "secondary", className: "mt-6 mr-2" })}>
            다시 열기
          </a>
          <Link href="/" className={buttonVariants({ className: "mt-6" })}>
            서재로 가기
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
