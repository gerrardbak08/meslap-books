"use client";

import { Bookmark as BookmarkIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { MarkSheet } from "@/components/mark-sheet";
import { PartOpener } from "@/components/part-opener";
import { ReaderMenu } from "@/components/reader-menu";
import { ReadingSettings } from "@/components/reading-settings";
import { SelectionBar } from "@/components/selection-bar";
import { buttonVariants } from "@/components/ui/button";
import { placeIn, splitTitle, type Part } from "@/lib/parts";
import {
  addBookmark,
  articleHref,
  markFinished,
  newId,
  readingStore,
  recordsStore,
  removeBookmarks,
  saveMark,
  settingsStore,
  type Location,
  type Mark,
} from "@/lib/storage";
import { firstLocation, rectOf, selectedSegments } from "@/lib/text-position";

const SWIPE_DISTANCE = 40;
/** 글자를 고르는 동안 바뀌는 선택이 멈추기를 기다리는 시간 */
const SELECTION_SETTLE = 150;

/** 검색 결과, 내 기록, 뒤 글에서 온 주소의 `?at=문단:글자`를 한 번 읽고 지운다. */
function takeTarget(): Location | null {
  const [, unit, offset] = /[?&]at=([\w.]+):(\d+)/.exec(window.location.search) ?? [];
  if (!unit) return null;
  window.history.replaceState(null, "", window.location.pathname);
  return { unit, offset: Number(offset) };
}

type Props = {
  slug: string;
  bookTitle: string;
  id: string;
  title: string;
  /** 이 글이 든 부 */
  part: Part;
  prevId?: string;
  nextId?: string;
  children: ReactNode;
};

/** 소수점까지 잰 쪽의 너비. 반올림한 clientWidth를 쓰면 뒤쪽으로 갈수록 글이 옆으로 밀린다. */
const widthOf = (view: HTMLElement) => view.getBoundingClientRect().width;

/** 첫 쪽에는 제목과 여는 말씀만 두고 말씀을 쪽의 아래에 놓는다. 한 쪽에 다 들어가지 않는 말씀은 제목 뒤로 이어 쓴다. */
function fitOpening(content: HTMLElement, page: number) {
  const title = content.querySelector<HTMLElement>(".opening");
  const verse = content.querySelector<HTMLElement>(".opening-verse");
  if (!title || !verse) return;
  title.style.minHeight = "";
  delete content.dataset.opening;
  const { paddingTop, paddingBottom } = getComputedStyle(content);
  const room = page - parseFloat(paddingTop) - parseFloat(paddingBottom);
  const length = [...verse.getClientRects()].reduce((sum, rect) => sum + rect.height, 0);
  // 소수점 아래를 버려 마지막 줄이 다음 쪽으로 밀리지 않게 한다.
  const space = Math.floor(room - length - parseFloat(getComputedStyle(verse).marginTop)) - 1;
  if (space < title.offsetHeight) return;
  title.style.minHeight = `${space}px`;
  content.dataset.opening = "page";
}

export function Reader({ slug, bookTitle, id, title, part, prevId, nextId, children }: Props) {
  const router = useRouter();
  const { mode, size, font } = settingsStore.use();
  const viewRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const progress = useRef<number | null>(null);
  /** 특정 글자를 보러 왔으면, 쪽을 다시 나눠도 그 글자가 있는 쪽을 보여 준다. */
  const target = useRef<Location | null>(null);
  /** 글꼴이 다 실리기 전에 생기는 스크롤은 읽은 위치로 기록하지 않는다. */
  const restoring = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [page, setPage] = useState({ index: 0, count: 1 });
  const [percent, setPercent] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  /** 부의 첫 글을 처음부터 펼치면 간지를 먼저 보여 준다. */
  const startsPart = part.ids[0] === id;
  const [opener, setOpener] = useState(false);
  /** 간지에 가려 아직 보지 못한 글은 다 읽은 것으로 적지 않는다. */
  const covered = useRef(false);
  const [selection, setSelection] = useState<ReturnType<typeof selectedSegments>>(null);
  const [editing, setEditing] = useState<{ mark: Mark; isNew: boolean } | null>(null);
  const [bookmarksHere, setBookmarksHere] = useState<string[]>([]);
  const allBookmarks = recordsStore.use().bookmarks;
  const bookmarks = useMemo(
    () => allBookmarks.filter((bookmark) => bookmark.slug === slug && bookmark.articleId === id),
    [allBookmarks, slug, id],
  );

  const record = useCallback(
    (value: number, atEnd: boolean) => {
      progress.current = value;
      setPercent(Math.round(value * 100));
      const place = { slug, id, bookTitle, title, progress: value, at: Date.now() };
      readingStore.update((current) => ({
        ...current,
        last: place,
        places: { ...current.places, [slug]: place },
      }));
      if (atEnd && !covered.current) markFinished(slug, id);
    },
    [slug, id, bookTitle, title],
  );

  const showOpener = useCallback((shown: boolean) => {
    covered.current = shown;
    setOpener(shown);
  }, []);

  const pageOf = useCallback((rect: DOMRect) => {
    const view = viewRef.current;
    const content = contentRef.current;
    if (!view || !content) return 0;
    return Math.floor((rect.left - content.getBoundingClientRect().left + 1) / widthOf(view));
  }, []);

  const showPage = useCallback(
    (index: number, count: number, at = count > 1 ? index / (count - 1) : 1) => {
      const view = viewRef.current;
      const content = contentRef.current;
      if (!view || !content) return;
      content.style.transform = `translateX(${-index * widthOf(view)}px)`;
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
      const { last, places } = readingStore.get();
      // 처음 읽는 사람에게는 메뉴가 어디 있는지 한 번 보여 준다.
      if (!last) setMenuOpen(true);
      target.current = takeTarget();
      progress.current = places[slug]?.id === id ? places[slug].progress : 0;
      showOpener(startsPart && !target.current && progress.current === 0);
    }

    let width = 0;
    let height = 0;
    const layout = () => {
      if (view.clientWidth === 0 || view.clientHeight === 0) return;
      width = view.clientWidth;
      height = view.clientHeight;
      const at = progress.current ?? 0;
      const rect = target.current && rectOf(content, target.current);
      fitOpening(content, mode === "page" ? height : 0);
      if (mode === "page") {
        view.scrollTop = 0;
        const count = Math.max(1, Math.ceil((content.scrollWidth - 1) / widthOf(view)));
        if (rect) showPage(Math.min(pageOf(rect), count - 1), count);
        else showPage(Math.round(at * (count - 1)), count, at);
      } else {
        content.style.transform = "";
        const top = rect && rect.top - view.getBoundingClientRect().top + view.scrollTop - rect.height;
        view.scrollTop = top ?? at * (view.scrollHeight - view.clientHeight);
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
      target.current = null;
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
  }, [mode, size, font, slug, id, pageOf, showPage, recordScroll, startsPart, showOpener]);

  const openArticle = useCallback(
    (target: string | undefined, atEnd = false) => {
      if (!target) return;
      // 앞 글로 되돌아갈 때는 그 글의 마지막 쪽에서 시작한다.
      router.replace(articleHref(slug, target, atEnd ? { unit: "end", offset: 0 } : undefined));
    },
    [router, slug],
  );

  const turn = useCallback(
    (step: 1 | -1) => {
      if (opener) {
        if (step === -1) return openArticle(prevId, true);
        showOpener(false);
        if (mode === "page") showPage(page.index, page.count);
        else recordScroll();
        return;
      }
      const index = page.index + step;
      target.current = null;
      setMenuOpen(false);
      if (startsPart && mode === "page" && index < 0) showOpener(true);
      else if (mode === "scroll" || index >= page.count) openArticle(step === 1 ? nextId : prevId);
      else if (index < 0) openArticle(prevId, true);
      else showPage(index, page.count);
    },
    [mode, page, nextId, prevId, openArticle, showPage, recordScroll, opener, startsPart, showOpener],
  );

  useEffect(() => {
    if (mode !== "page" && !opener) return;
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") turn(1);
      if (event.key === "ArrowLeft" || event.key === "PageUp") turn(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, opener, turn]);

  // 글자를 고르면 아래에 형광펜 도구를 띄운다.
  useEffect(() => {
    let timer: number;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setSelection(contentRef.current && selectedSegments(contentRef.current));
      }, SELECTION_SETTLE);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, []);

  // 지금 화면에 책갈피가 있는지 본다.
  useEffect(() => {
    const view = viewRef.current;
    const content = contentRef.current;
    if (!view || !content) return;
    const box = view.getBoundingClientRect();
    const visible = bookmarks.filter(({ location }) => {
      const rect = rectOf(content, location);
      if (!rect) return false;
      return mode === "page" ? pageOf(rect) === page.index : rect.bottom > box.top && rect.top < box.bottom;
    });
    setBookmarksHere(visible.map((bookmark) => bookmark.id));
  }, [bookmarks, mode, page, percent, pageOf]);

  const article = { slug, articleId: id, bookTitle, title };

  const toggleBookmark = () => {
    if (bookmarksHere.length > 0) return removeBookmarks(bookmarksHere);
    const view = viewRef.current;
    const content = contentRef.current;
    if (!view || !content) return;
    const top = view.getBoundingClientRect().top;
    const first = firstLocation(content, (rect) =>
      mode === "page" ? pageOf(rect) >= page.index : rect.top >= top - 1,
    );
    if (first) addBookmark({ ...article, ...first, id: newId(), createdAt: Date.now() });
  };

  const newMark = (color: Mark["color"]): Mark | null =>
    selection && { ...article, ...selection, id: newId(), color, note: "", createdAt: Date.now() };
  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };

  /** 고른 글자를 풀려고 누른 것은 쪽 넘김으로 보지 않는다. */
  const selectingAtPress = useRef(false);
  const hasSelection = () => window.getSelection()?.isCollapsed === false;

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if ((mode !== "page" && !opener) || !start || !touch || hasSelection()) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // 간지는 위로 밀어도 넘어간다. 스크롤로 읽는 사람의 손버릇이다.
    if (opener && dy < -SWIPE_DISTANCE && -dy > Math.abs(dx)) return turn(1);
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy)) return;
    turn(dx < 0 ? 1 : -1);
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const element = event.target as Element;
    if (selectingAtPress.current || hasSelection()) return;
    const markId = element.closest<HTMLElement>("[data-mark]")?.dataset.mark;
    const mark = markId && recordsStore.get().marks.find((candidate) => candidate.id === markId);
    if (mark) return setEditing({ mark, isNew: false });
    if (element.closest("a, button")) return;
    if (menuOpen) return setMenuOpen(false);
    const box = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - box.left) / box.width;
    if (mode === "page" && position < 1 / 3) turn(-1);
    else if (mode === "page" && position > 2 / 3) turn(1);
    else setMenuOpen(true);
  };

  /** 간지의 왼쪽 3분의 1을 누르면 앞 글로, 나머지를 누르면 첫 글로 간다. 키보드로 누르면(detail 0) 첫 글이다. */
  const onOpenerClick = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    turn(event.detail > 0 && event.clientX - box.left < box.width / 3 ? -1 : 1);
  };

  const paged = mode === "page";
  const moveTo = (value: number) => {
    const view = viewRef.current;
    target.current = null;
    if (paged) showPage(value, page.count);
    else if (view) view.scrollTop = (value / 100) * (view.scrollHeight - view.clientHeight);
  };

  return (
    <div data-book={slug} data-size={size} className="reader-frame relative mx-auto flex h-dvh max-w-app flex-col">
      <header inert={opener} className="pt-safe text-xs text-muted-foreground">
        <div className="flex h-10 items-center justify-between gap-3 px-(--reader-side)">
          {/* 첫 쪽에는 글 제목이 크게 있으므로 부 이름을, 그 뒤로는 글 제목을 적는다. */}
          <p className="truncate">
            {paged && page.index === 0 ? `${part.number}부 ${splitTitle(part.title).main}` : title}
          </p>
          {bookmarksHere.length > 0 && (
            <BookmarkIcon role="img" aria-label="책갈피한 쪽" className="size-5 shrink-0 fill-accent text-accent" />
          )}
        </div>
      </header>

      <main
        ref={viewRef}
        inert={opener}
        className="reader min-h-0 flex-1"
        data-mode={mode}
        data-font={font}
        onScroll={paged ? undefined : recordScroll}
        onPointerDown={() => (selectingAtPress.current = hasSelection())}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onClick={onClick}
      >
        <article ref={contentRef} className="reader-content">
          {children}
          {!paged && (
            <nav aria-label="다른 글" className="flex gap-2 pt-2 pb-6 font-sans">
              {prevId && (
                <Link
                  href={`/books/${slug}/${prevId}`}
                  replace
                  className={buttonVariants({ variant: "secondary", className: "flex-1" })}
                >
                  이전 글
                </Link>
              )}
              {nextId && (
                <Link href={`/books/${slug}/${nextId}`} replace className={buttonVariants({ className: "flex-1" })}>
                  다음 글
                </Link>
              )}
            </nav>
          )}
        </article>
      </main>

      <footer inert={opener} className="pb-safe text-xs text-muted-foreground">
        <button
          type="button"
          aria-label="읽기 메뉴"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="flex h-11 w-full items-center justify-between gap-3 px-(--reader-side) tabular-nums"
        >
          <span className="text-foreground">{placeIn([part], id)?.label}</span>
          <output>{paged ? `${page.index + 1} / ${page.count}쪽` : `${percent}%`}</output>
        </button>
      </footer>

      {opener && (
        <button
          type="button"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onClick={onOpenerClick}
          className="absolute inset-0 z-30 text-start"
        >
          <PartOpener slug={slug} part={part} />
        </button>
      )}
      {menuOpen && !opener && !selection && (
        <ReaderMenu
          slug={slug}
          title={title}
          bookmarked={bookmarksHere.length > 0}
          onBookmark={toggleBookmark}
          onSettings={() => dialogRef.current?.showModal()}
          paged={paged}
          value={paged ? page.index : percent}
          max={paged ? page.count - 1 : 100}
          onMove={moveTo}
        />
      )}
      {selection && !editing && (
        <SelectionBar
          onColor={(color) => {
            const mark = newMark(color);
            if (mark) saveMark(mark);
            clearSelection();
          }}
          onNote={() => {
            const mark = newMark("yellow");
            clearSelection();
            if (mark) setEditing({ mark, isNew: true });
          }}
        />
      )}
      {editing && (
        <MarkSheet key={editing.mark.id} {...editing} onClose={() => setEditing(null)} />
      )}
      <BottomSheet ref={dialogRef} title="글자와 배경">
        <ReadingSettings />
      </BottomSheet>
    </div>
  );
}
