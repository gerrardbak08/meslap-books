"use client";

import { ALargeSmall, Bookmark, ChevronLeft, Highlighter, List, Search } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const itemClass = "flex h-16 flex-1 flex-col items-center justify-center gap-1.5 text-xs font-medium active:bg-surface";

type Props = {
  slug: string;
  title: string;
  bookmarked: boolean;
  onBookmark: () => void;
  onSettings: () => void;
  /** 쪽 넘기기면 0부터 센 쪽, 스크롤이면 0~100% */
  value: number;
  max: number;
  paged: boolean;
  onMove: (value: number) => void;
};

export function ReaderMenu(props: Props) {
  const { slug, title, bookmarked, onBookmark, onSettings, value, max, paged, onMove } = props;
  const label = (at: number) => (paged ? `${at + 1}쪽` : `${at}%`);
  return (
    <>
      <div className="absolute inset-x-0 top-0 z-10 border-b bg-background pt-safe">
        <div className="flex h-bar items-center gap-1 px-2">
          <Link href="/" aria-label="서재로" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ChevronLeft aria-hidden className="size-7" />
          </Link>
          <p className="min-w-0 flex-1 truncate font-bold">{title}</p>
          <Button variant="ghost" size="icon" aria-label="책갈피" aria-pressed={bookmarked} onClick={onBookmark}>
            <Bookmark aria-hidden className={cn("size-6", bookmarked && "fill-accent text-accent")} />
          </Button>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-10 border-t bg-background pb-safe">
        <div className="flex items-center gap-3 px-5 pt-2 text-sm tabular-nums">
          <span className="min-w-9 font-bold text-accent">{label(value)}</span>
          <input
            type="range"
            className="page-slider min-w-0 flex-1"
            aria-label="읽는 위치"
            aria-valuetext={label(value)}
            min={0}
            max={max}
            value={value}
            style={{ "--filled": `${max > 0 ? (value / max) * 100 : 100}%` } as CSSProperties}
            onChange={(event) => onMove(event.currentTarget.valueAsNumber)}
          />
          <span className="text-muted-foreground">{label(max)}</span>
        </div>
        <div className="flex px-3 pb-1">
          <Link href={`/books/${slug}`} className={itemClass}>
            <List aria-hidden className="size-6" strokeWidth={1.75} />
            목차
          </Link>
          <Link href="/search" className={itemClass}>
            <Search aria-hidden className="size-6" strokeWidth={1.75} />
            검색
          </Link>
          <Link href="/records" className={itemClass}>
            <Highlighter aria-hidden className="size-6" strokeWidth={1.75} />내 기록
          </Link>
          <button type="button" className={itemClass} onClick={onSettings}>
            <ALargeSmall aria-hidden className="size-6" strokeWidth={1.75} />
            글자와 배경
          </button>
        </div>
      </div>
    </>
  );
}
