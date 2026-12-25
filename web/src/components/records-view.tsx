"use client";

import { Bookmark as BookmarkIcon, Highlighter, NotebookPen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MARK_STYLE } from "@/components/mark-colors";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  addBookmark,
  articleHref,
  recordsStore,
  removeBookmarks,
  removeMark,
  saveMark,
  type Bookmark,
  type Mark,
} from "@/lib/storage";
import { cn } from "@/lib/utils";

type Entry = { kind: "mark" | "note"; item: Mark } | { kind: "bookmark"; item: Bookmark };

const KINDS = {
  mark: { label: "형광펜", icon: Highlighter, guide: "읽다가 마음에 남는 글을 길게 눌러 고르면 색을 칠할 수 있습니다." },
  note: { label: "메모", icon: NotebookPen, guide: "글을 길게 눌러 고른 뒤 메모를 누르면 생각을 적을 수 있습니다." },
  bookmark: { label: "책갈피", icon: BookmarkIcon, guide: "읽는 화면 가운데를 누르고 오른쪽 위 책갈피를 누르면 그 쪽이 저장됩니다." },
};
const FILTERS = [
  { value: "all", label: "전체" },
  ...(["mark", "note", "bookmark"] as const).map((value) => ({ value, label: KINDS[value].label })),
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const dateFormat = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" });

function RecordRow({ entry, onRemove }: { entry: Entry; onRemove: () => void }) {
  const { icon: Icon, label } = KINDS[entry.kind];
  const { item } = entry;
  const segment = "segments" in item ? item.segments[0] : undefined;
  const at = "location" in item ? item.location : segment && { unit: segment.unit, offset: segment.start };
  return (
    <li className="flex items-start gap-1 border-b">
      <Link href={articleHref(item.slug, item.articleId, at)} className="min-w-0 flex-1 py-4 active:bg-surface">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Icon aria-hidden className="size-4" />
          {label}
          <time dateTime={new Date(item.createdAt).toISOString()} className="ml-1">
            {dateFormat.format(item.createdAt)}
          </time>
        </span>
        <span className="mt-2 line-clamp-4 font-book leading-relaxed whitespace-pre-line">
          {"color" in item ? <mark className={cn("text-foreground", MARK_STYLE[item.color].className)}>{item.text}</mark> : `${item.excerpt}…`}
        </span>
        {"note" in item && item.note && (
          <span className="mt-2 block rounded-lg bg-surface p-3 whitespace-pre-line">{item.note}</span>
        )}
        <span className="mt-2 block text-sm font-semibold">{item.title}</span>
        <span className="block truncate text-sm text-muted-foreground">{item.bookTitle}</span>
      </Link>
      <Button variant="ghost" size="icon" aria-label={`${label} 지우기`} className="mt-1.5 -mr-3" onClick={onRemove}>
        <Trash2 aria-hidden className="size-5 text-muted-foreground" />
      </Button>
    </li>
  );
}

export function RecordsView() {
  const { marks, bookmarks } = recordsStore.use();
  const [filter, setFilter] = useState<Filter>("all");
  const [removed, setRemoved] = useState<Entry | null>(null);

  const entries: Entry[] = [
    ...marks.map((item): Entry => ({ kind: item.note ? "note" : "mark", item })),
    ...bookmarks.map((item): Entry => ({ kind: "bookmark", item })),
  ].sort((a, b) => b.item.createdAt - a.item.createdAt);
  const shown = entries.filter(({ kind }) => filter === "all" || kind === filter);

  const remove = (entry: Entry) => {
    if (entry.kind === "bookmark") removeBookmarks([entry.item.id]);
    else removeMark(entry.item.id);
    setRemoved(entry);
  };
  const restore = () => {
    if (!removed) return;
    if (removed.kind === "bookmark") addBookmark(removed.item);
    else saveMark(removed.item);
    setRemoved(null);
  };

  return (
    <>
      <div role="group" aria-label="기록 종류" className="sticky top-safe z-10 flex border-b bg-background px-3">
        {FILTERS.map(({ value, label }) => {
          const count = value === "all" ? entries.length : entries.filter(({ kind }) => kind === value).length;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "-mb-px flex h-12 flex-1 items-center justify-center gap-1 border-b-2 border-transparent",
                filter === value ? "border-foreground font-bold" : "text-muted-foreground",
              )}
            >
              {label}
              <span className="text-sm tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      {shown.length > 0 ? (
        <ul className="px-5">
          {shown.map((entry) => (
            <RecordRow key={entry.item.id} entry={entry} onRemove={() => remove(entry)} />
          ))}
        </ul>
      ) : (
        <div className="px-5 pt-6">
          <h2 className="text-lg font-bold">
            {filter === "all" ? "아직 남긴 기록이 없습니다" : `아직 ${KINDS[filter].label} 기록이 없습니다`}
          </h2>
          <ul className="mt-4 space-y-4">
            {(filter === "all" ? (["mark", "note", "bookmark"] as const) : [filter]).map((kind) => {
              const { icon: Icon, label, guide } = KINDS[kind];
              return (
                <li key={kind} className="flex gap-3">
                  <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
                  <p>
                    <span className="font-semibold">{label}</span>
                    <span className="mt-0.5 block text-muted-foreground">{guide}</span>
                  </p>
                </li>
              );
            })}
          </ul>
          <Link href="/" className={buttonVariants({ className: "mt-6" })}>
            책 고르러 가기
          </Link>
        </div>
      )}

      {removed && (
        <div className="fixed inset-x-0 bottom-14 mb-safe">
          <div
            role="status"
            className="mx-auto flex max-w-app items-center justify-between bg-foreground pr-2 pl-5 text-background"
          >
            {KINDS[removed.kind].label} 기록을 지웠습니다
            <Button variant="ghost" className="text-background active:bg-transparent" onClick={restore}>
              되돌리기
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
