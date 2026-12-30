"use client";

import { useSyncExternalStore } from "react";
import { savedBooksStore } from "@/lib/storage";
import { IN_APP } from "@/lib/target";

const BUILD = process.env.NEXT_PUBLIC_BUILD;
const PREFIX = "meslap-web-";
const CACHE = PREFIX + BUILD;
const SHELL = ["/", "/search", "/records", "/settings", "/settings/about", "/settings/policy", "/offline"];
const AT_ONCE = 6;
/** 본문과 화면에 쓰는 글꼴 */
const FONTS = ['400 1em "Gowun Batang"', '700 1em "Gowun Batang"', '1em "Pretendard Variable"', '1em "Noto Serif KR Books"'];

/** 앱에는 모든 책이 들어 있어서 따로 저장할 것이 없다. */
export const canSaveOffline = () =>
  !IN_APP && process.env.NODE_ENV === "production" && "serviceWorker" in navigator && "caches" in window;

async function inTurns<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

async function saveAssets(cache: Cache, paths: Iterable<string>) {
  await inTurns([...new Set(paths)], async (path) => {
    if (!(await cache.match(path))) await cache.add(path);
  });
}

/** 화면 하나와 그 화면이 쓰는 코드, 표지를 저장하고 HTML을 돌려준다. */
async function savePage(cache: Cache, path: string) {
  const response = await fetch(path, { headers: { Accept: "text/html" } });
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  const html = await response.clone().text();
  await cache.put(path, response);
  const assets = [...html.matchAll(/(?:\/_next\/|\b)(static\/(?:chunks|css)\/[^"'\\\s]+?\.(?:js|css))/g)].map(
    ([, file]) => `/_next/${file}`,
  );
  const covers = [...html.matchAll(/\/covers\/[\w-]+\.webp/g)].map(([file]) => file);
  await saveAssets(cache, [...assets, ...covers]);
  return html;
}

/** 이 글자들에 필요한 글꼴 조각만 받아 저장한다. */
async function saveFonts(cache: Cache, characters: Set<string>) {
  await Promise.all(FONTS.map((font) => document.fonts.load(font, [...characters].join(""))));
  const loaded = performance
    .getEntriesByType("resource")
    .map(({ name }) => new URL(name))
    .filter(({ origin, pathname }) => origin === location.origin && pathname.endsWith(".woff2"));
  await saveAssets(cache, loaded.map(({ pathname }) => pathname));
}

const textOf = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";

type Job = { slug: string; percent: number } | { slug: string; failed: true };
let job: Job | null = null;
const listeners = new Set<() => void>();
const setJob = (next: Job | null) => {
  job = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSavingJob = () => useSyncExternalStore(subscribe, () => job, () => null);

async function saveBook(cache: Cache, slug: string) {
  const contents = await savePage(cache, `/books/${slug}`);
  const articles = [...new Set(contents.match(new RegExp(`/books/${slug}/\\d+`, "g")))];
  if (articles.length === 0) throw new Error(`${slug}: 글을 찾지 못함`);
  const characters = new Set(textOf(contents));
  let done = 0;
  await inTurns(articles, async (path) => {
    for (const character of textOf(await savePage(cache, path))) characters.add(character);
    setJob({ slug, percent: Math.floor((++done / articles.length) * 100) });
  });
  await saveFonts(cache, characters);
}

/** 책을 차례로 저장한다. 실패하면 그 책에서 멈추고, 다시 누르면 남은 책부터 이어 간다. */
export async function saveBooks(slugs: string[]) {
  if (job && !("failed" in job)) return;
  for (const slug of slugs) {
    setJob({ slug, percent: 0 });
    try {
      const cache = await caches.open(CACHE);
      await saveBook(cache, slug);
      savedBooksStore.update((saved) => (saved.includes(slug) ? saved : [...saved, slug]));
    } catch {
      return setJob({ slug, failed: true });
    }
  }
  setJob(null);
  // 저장 공간이 모자랄 때 먼저 지워지지 않도록 부탁한다. 거절되어도 읽기에는 문제가 없다.
  await navigator.storage?.persist?.().catch(() => false);
}

export async function removeSavedBooks() {
  savedBooksStore.update(() => []);
  const cache = await caches.open(CACHE);
  const pages = (await cache.keys()).filter(({ url }) => new URL(url).pathname.startsWith("/books/"));
  await Promise.all(pages.map((request) => cache.delete(request)));
}

/** 앱을 열 때마다: 기본 화면을 저장하고, 새 배포본이면 저장한 책도 새로 받은 뒤 옛 저장본을 지운다. */
export async function prepareOffline() {
  if (!canSaveOffline()) return;
  performance.setResourceTimingBufferSize(2000);
  await navigator.serviceWorker.register(`/sw.js?v=${BUILD}`);
  const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  const cache = await caches.open(CACHE);
  if (!(await cache.match("/offline"))) {
    const characters = new Set<string>();
    await inTurns(SHELL, async (path) => {
      for (const character of textOf(await savePage(cache, path))) characters.add(character);
    });
    await saveFonts(cache, characters);
  }
  if (names.length === 0) return;
  for (const slug of savedBooksStore.get()) await saveBook(cache, slug);
  setJob(null);
  await Promise.all(names.map((name) => caches.delete(name)));
}
