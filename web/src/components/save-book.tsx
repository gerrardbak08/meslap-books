"use client";

import { CircleAlert, CircleCheck, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canSaveOffline, removeSavedBooks, saveBooks, useSavingJob } from "@/lib/offline";
import { savedBooksStore } from "@/lib/storage";
import { useMounted } from "@/lib/use-mounted";

function Failed() {
  return (
    <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      저장하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.
    </p>
  );
}

export function SaveBook({ slug }: { slug: string }) {
  const saved = savedBooksStore.use().includes(slug);
  const job = useSavingJob();
  if (!useMounted() || !canSaveOffline()) return null;

  if (saved) {
    return (
      <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-accent">
        <CircleCheck aria-hidden className="size-4" />
        기기에 저장됨, 인터넷 없이 읽을 수 있습니다
      </p>
    );
  }
  const busy = job !== null && !("failed" in job);
  const mine = job?.slug === slug;
  return (
    <div className="mt-4">
      <Button variant="secondary" className="w-full tabular-nums" disabled={busy} onClick={() => saveBooks([slug])}>
        <Download aria-hidden className="size-5" />
        {busy ? (mine ? `저장하는 중 ${job.percent}%` : "다른 책을 저장하는 중") : "기기에 저장"}
      </Button>
      {mine && !busy && <Failed />}
    </div>
  );
}

export function SavedBooks({ books }: { books: { slug: string; title: string }[] }) {
  const saved = savedBooksStore.use();
  const job = useSavingJob();
  if (!useMounted() || !canSaveOffline()) return null;

  const left = books.filter(({ slug }) => !saved.includes(slug));
  const busy = job !== null && !("failed" in job);
  return (
    <section className="mt-8 border-t pt-6">
      <h2 className="font-semibold">인터넷 없이 읽기</h2>
      <p role="status" className="mt-1 text-sm text-muted-foreground tabular-nums">
        {busy
          ? `${books.find(({ slug }) => slug === job.slug)?.title} 저장하는 중 ${job.percent}%`
          : `${books.length}권 중 ${saved.length}권을 이 기기에 저장했습니다.`}
      </p>
      <div className="mt-3 flex gap-2">
        {left.length > 0 && (
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => saveBooks(left.map(({ slug }) => slug))}>
            <Download aria-hidden className="size-5" />
            모두 저장
          </Button>
        )}
        {saved.length > 0 && (
          <Button variant="secondary" className="flex-1" disabled={busy} onClick={removeSavedBooks}>
            저장한 책 지우기
          </Button>
        )}
      </div>
      {job && !busy && <Failed />}
    </section>
  );
}
