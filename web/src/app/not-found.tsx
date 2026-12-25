import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <PageShell>
      <div className="pt-safe">
        <div className="px-5 pt-16 text-center">
          <h1 className="text-xl font-bold">찾는 글이 없습니다</h1>
          <Link href="/" className={buttonVariants({ className: "mt-6" })}>
            서재로 가기
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
