import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { buttonVariants } from "@/components/ui/button";

type Props = {
  title?: string;
  /** 주 메뉴 화면 안쪽의 화면이면 돌아갈 곳을 준다. 제목이 작아지고 왼쪽에 돌아가기 단추가 생긴다. */
  back?: { href: string; label: string };
  children: ReactNode;
};

export function PageShell({ title, back, children }: Props) {
  return (
    <>
      <main className="mx-auto max-w-app pb-28">
        {title && (
          <header className="pt-safe">
            {back ? (
              <div className="flex h-bar items-center gap-1 px-2">
                <Link href={back.href} aria-label={back.label} className={buttonVariants({ variant: "ghost", size: "icon" })}>
                  <ChevronLeft aria-hidden className="size-7" />
                </Link>
                <h1 className="min-w-0 flex-1 truncate font-bold">{title}</h1>
              </div>
            ) : (
              <h1 className="flex h-bar items-center px-5 text-2xl font-extrabold tracking-tight">{title}</h1>
            )}
          </header>
        )}
        {children}
      </main>
      <BottomNav />
    </>
  );
}
