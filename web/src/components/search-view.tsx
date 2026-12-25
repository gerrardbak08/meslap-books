"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { find, prepareFind, type Found } from "@/lib/find";
import { MAX_QUERY } from "@/lib/search";
import { articleHref } from "@/lib/storage";
import { IN_APP } from "@/lib/target";

const EXAMPLES = ["믿음", "은혜", "성령 충만", "회개", "하나님의 뜻"];
const TYPING_PAUSE = 250;

type State = { status: "loading" } | { status: "error" } | ({ status: "done" } & Found);

function Results({ state, query, onRetry }: { state: State; query: string; onRetry: () => void }) {
  if (state.status === "loading") {
    return (
      <ul aria-label="찾는 중" className="px-5">
        {[0, 1, 2, 3].map((row) => (
          <li key={row} className="flex gap-4 border-b py-4">
            <div className="h-18 w-12 rounded-sm bg-surface" />
            <div className="flex-1 space-y-2.5 pt-1">
              <div className="h-4 w-1/2 rounded-sm bg-surface" />
              <div className="h-4 rounded-sm bg-surface" />
              <div className="h-4 w-4/5 rounded-sm bg-surface" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="px-5 pt-6">
        <p className="font-bold">검색 결과를 불러오지 못했습니다</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {IN_APP ? "잠시 뒤에 다시 찾아 보세요." : "인터넷 연결을 확인하고 다시 찾아 보세요."}
        </p>
        <Button className="mt-4" onClick={onRetry}>
          다시 찾기
        </Button>
      </div>
    );
  }
  if (state.total === 0) {
    return (
      <div className="px-5 pt-6">
        <p className="font-bold">“{query}”이(가) 나오는 글이 없습니다</p>
        <p className="mt-1 text-sm text-muted-foreground">더 짧은 낱말로 찾아 보세요.</p>
      </div>
    );
  }
  return (
    <>
      <p role="status" className="px-5 pt-4 text-sm text-muted-foreground">
        <span className="font-bold text-foreground">{state.total}편</span>에서 찾았습니다.
        {state.total > state.results.length && ` 많이 나오는 순서로 ${state.results.length}편을 보여 드립니다.`}
      </p>
      <ul className="px-5">
        {state.results.map(({ slug, id, bookTitle, title, hit }) => (
          <li key={`${slug}/${id}`} className="border-b">
            <Link
              href={articleHref(slug, id, hit ? { unit: hit.unit, offset: hit.offset } : undefined)}
              className="flex gap-4 py-4 active:bg-surface"
            >
              <BookCover slug={slug} title="" className="w-12 self-start" />
              <span className="min-w-0 flex-1">
                <span className="block leading-snug font-bold">{title}</span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{bookTitle}</span>
                {hit && (
                  <span className="mt-1.5 line-clamp-2 text-sm leading-relaxed">
                    {hit.before}
                    <mark className="bg-mark-yellow text-foreground">{hit.match}</mark>
                    {hit.after}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function SearchView() {
  const [text, setText] = useState(useSearchParams().get("q") ?? "");
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });
  const inputRef = useRef<HTMLInputElement>(null);
  const query = text.trim();

  useEffect(prepareFind, []);

  // 글을 보고 돌아왔을 때 찾던 말이 남아 있도록 주소에도 적는다.
  useEffect(() => {
    window.history.replaceState(null, "", query ? `/search?q=${encodeURIComponent(query)}` : "/search");
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let next: State;
      try {
        next = { status: "done", ...(await find(query, controller.signal)) };
      } catch {
        next = { status: "error" };
      }
      // 그사이 찾는 말이 바뀌었으면 늦게 온 결과는 버린다.
      if (!controller.signal.aborted) setState(next);
    }, TYPING_PAUSE);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, attempt]);

  const change = (value: string) => {
    if (value.trim() !== query) setState({ status: "loading" });
    setText(value);
  };

  return (
    <>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          inputRef.current?.blur();
        }}
        className="sticky top-safe z-10 bg-background px-5 py-2"
      >
        <div className="flex h-12 items-center rounded-lg bg-surface pl-3.5 has-focus-visible:outline-2 has-focus-visible:outline-accent">
          <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="search"
            aria-label="찾을 말"
            placeholder="13권 전체에서 찾기"
            maxLength={MAX_QUERY}
            value={text}
            onChange={(event) => change(event.currentTarget.value)}
            className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base outline-none placeholder:text-muted-foreground"
          />
          {text && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="지우기"
              onClick={() => {
                change("");
                inputRef.current?.focus();
              }}
            >
              <X aria-hidden className="size-5" />
            </Button>
          )}
        </div>
      </form>
      {query ? (
        <Results
          state={state}
          query={query}
          onRetry={() => {
            setState({ status: "loading" });
            setAttempt((count) => count + 1);
          }}
        />
      ) : (
        <section className="px-5 pt-5">
          <h2 className="mb-3 font-bold">이런 말로 찾아 보세요</h2>
          <ul className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <li key={example}>
                <Button variant="secondary" className="h-11 px-4 font-medium" onClick={() => change(example)}>
                  {example}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
