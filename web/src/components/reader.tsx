"use client";

import { ChevronLeft, ChevronRight, List, Type, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { ReadingSettings } from "@/components/reading-settings";
import { Button, buttonVariants } from "@/components/ui/button";
import { markFinished, readingStore, settingsStore } from "@/lib/storage";
import { cn } from "@/lib/utils";

const SWIPE_DISTANCE = 40;

/** 앞 글로 되돌아갈 때는 그 글의 마지막 쪽에서 시작한다. */
let startAtEnd = false;

type Props = {
  slug: string;
  bookTitle: string;
  id: string;
  title: string;
  prevId?: string;
  nextId?: string;
  children: ReactNode;
};

export function Reader({ slug, bookTitle, id, title, prevId, nextId, children }: Props) {
  const router = useRouter();
  const { mode, size, font } = settingsStore.use();
  const viewRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const progress = useRef<number | null>(null);
  /** 글꼴이 다 실리기 전에 생기는 스크롤은 읽은 위치로 기록하지 않는다. */
  const restoring = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [page, setPage] = useState({ index: 0, count: 1 });
  const [percent, setPercent] = useState(0);

  const record = useCallback(
    (value: number, atEnd: boolean) => {
      progress.current = value;
      setPercent(Math.round(value * 100));
      readingStore.update((current) => ({ ...current, last: { slug, id, bookTitle, title, progress: value } }));
      if (atEnd) markFinished(slug, id);
    },
    [slug, id, bookTitle, title],
  );

  const showPage = useCallback(
    (index: number, count: number, at = count > 1 ? index / (count - 1) : 1) => {
      const view = viewRef.current;
      const content = contentRef.current;
      if (!view || !content) return;
      content.style.transform = `translateX(${-index * view.clientWidth}px)`;
      setPage({ index, count });
      record(at, index === count - 1);
    },
    [record],
  );

  const recordScroll = useCallback(() => {
    const view = viewRef.current;
    if (!view || restoring.current) return;
    const range = view.scrollHeight - view.clientHeight;
    const value = range > 0 ? Math.min(1, Math.max(0, view.scrollTop / range)) : 1;
    record(value, range - view.scrollTop < 8);
  }, [record]);

  // 화면 크기, 글자 크기, 글꼴이 바뀌면 쪽을 다시 나누고 읽던 위치를 지킨다.
  useLayoutEffect(() => {
    const view = viewRef.current;
    const content = contentRef.current;
    if (!view || !content) return;

    if (progress.current === null) {
      const last = readingStore.get().last;
      progress.current = startAtEnd ? 1 : last?.slug === slug && last.id === id ? last.progress : 0;
      startAtEnd = false;
    }

    let width = 0;
    let height = 0;
    const layout = () => {
      if (view.clientWidth === 0 || view.clientHeight === 0) return;
      width = view.clientWidth;
      height = view.clientHeight;
      const at = progress.current ?? 0;
      if (mode === "page") {
        view.scrollTop = 0;
        const count = Math.max(1, Math.ceil((content.scrollWidth - 1) / width));
        showPage(Math.round(at * (count - 1)), count, at);
      } else {
        content.style.transform = "";
        view.scrollTop = at * (view.scrollHeight - view.clientHeight);
        setPercent(Math.round(at * 100));
      }
    };

    let active = true;
    const relayout = () => {
      if (active && (mode === "page" || restoring.current)) layout();
    };
    const finishRestoring = () => {
      if (!active || !restoring.current) return;
      restoring.current = false;
      recordScroll();
    };

    restoring.current = mode === "scroll";
    layout();
    document.fonts.ready.then(relayout).then(finishRestoring);
    document.fonts.addEventListener("loadingdone", relayout);
    view.addEventListener("pointerdown", finishRestoring);
    view.addEventListener("wheel", finishRestoring, { passive: true });
    const observer = new ResizeObserver(() => {
      if (view.clientWidth !== width || view.clientHeight !== height) layout();
    });
    observer.observe(view);
    return () => {
      active = false;
      document.fonts.removeEventListener("loadingdone", relayout);
      view.removeEventListener("pointerdown", finishRestoring);
      view.removeEventListener("wheel", finishRestoring);
      observer.disconnect();
    };
  }, [mode, size, font, slug, id, showPage, recordScroll]);

  const openArticle = useCallback(
    (target: string | undefined, atEnd = false) => {
      if (!target) return;
      startAtEnd = atEnd;
      router.replace(`/books/${slug}/${target}`);
    },
    [router, slug],
  );

  const turn = useCallback(
    (step: 1 | -1) => {
      const index = page.index + step;
      if (mode === "scroll" || index >= page.count) openArticle(step === 1 ? nextId : prevId);
      else if (index < 0) openArticle(prevId, true);
      else showPage(index, page.count);
    },
    [mode, page, nextId, prevId, openArticle, showPage],
  );

  useEffect(() => {
    if (mode !== "page") return;
    const onKey = (event: KeyboardEvent) => {
      if (dialogRef.current?.open) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") turn(1);
      if (event.key === "ArrowLeft" || event.key === "PageUp") turn(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, turn]);

  const hasSelection = () => window.getSelection()?.isCollapsed === false;

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (mode !== "page" || !start || !touch || hasSelection()) return;
    const dx = touch.clientX - start.x;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(touch.clientY - start.y)) return;
    turn(dx < 0 ? 1 : -1);
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (mode !== "page" || hasSelection() || (event.target as Element).closest("a, button")) return;
    const box = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - box.left) / box.width;
    if (position < 1 / 3) turn(-1);
    else if (position > 2 / 3) turn(1);
  };

  const paged = mode === "page";
  const position = paged ? `${page.index + 1} / ${page.count}` : `${percent}%`;
  const filled = paged ? (page.count > 1 ? (page.index / (page.count - 1)) * 100 : 100) : percent;
  const moveTo = (value: number) => {
    const view = viewRef.current;
    if (paged) showPage(value, page.count);
    else if (view) view.scrollTop = (value / 100) * (view.scrollHeight - view.clientHeight);
  };
  const canGoBack = Boolean(prevId) || (paged && page.index > 0);
  const canGoOn = Boolean(nextId) || (paged && page.index < page.count - 1);

  return (
    <div className="mx-auto flex h-dvh max-w-app flex-col">
      <header className="pt-safe">
        <div className="flex h-bar items-center gap-1 px-2">
          <Link
            href={`/books/${slug}`}
            aria-label="목차"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <List aria-hidden className="size-6" />
          </Link>
          <p className="min-w-0 flex-1 truncate text-center text-sm text-muted-foreground">{bookTitle}</p>
          <Button variant="ghost" size="icon" aria-label="읽기 설정" onClick={() => dialogRef.current?.showModal()}>
            <Type aria-hidden className="size-6" />
          </Button>
        </div>
      </header>

      <main
        ref={viewRef}
        className="reader min-h-0 flex-1"
        data-mode={mode}
        data-size={size}
        data-font={font}
        onScroll={paged ? undefined : recordScroll}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onClick={onClick}
      >
        <article ref={contentRef} className="reader-content">
          {children}
        </article>
      </main>

      <footer className="pb-safe">
        <div className="flex h-bar items-center px-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={paged ? "이전 쪽" : "이전 글"}
            disabled={!canGoBack}
            onClick={() => turn(-1)}
          >
            <ChevronLeft aria-hidden className="size-6" />
          </Button>
          <input
            type="range"
            className="page-slider min-w-0 flex-1"
            aria-label="읽는 위치"
            aria-valuetext={position}
            min={0}
            max={paged ? page.count - 1 : 100}
            value={paged ? page.index : percent}
            style={{ "--filled": `${filled}%` } as CSSProperties}
            onChange={(event) => moveTo(event.currentTarget.valueAsNumber)}
          />
          <output className="w-18 shrink-0 text-center font-mono text-sm text-muted-foreground">{position}</output>
          <Button
            variant="ghost"
            size="icon"
            aria-label={paged ? "다음 쪽" : "다음 글"}
            disabled={!canGoOn}
            onClick={() => turn(1)}
          >
            <ChevronRight aria-hidden className="size-6" />
          </Button>
        </div>
      </footer>

      <dialog
        ref={dialogRef}
        aria-label="읽기 설정"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className={cn(
          "mx-auto mt-auto mb-0 w-full max-w-app rounded-t-xl border-t bg-background text-foreground",
          "backdrop:bg-foreground/30",
        )}
      >
        <div className="px-5 pt-3 pb-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">읽기 설정</h2>
            <Button variant="ghost" size="icon" aria-label="닫기" onClick={() => dialogRef.current?.close()}>
              <X aria-hidden className="size-6" />
            </Button>
          </div>
          <ReadingSettings />
        </div>
      </dialog>
    </div>
  );
}
