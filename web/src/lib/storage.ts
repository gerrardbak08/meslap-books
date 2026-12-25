"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";

const keys: string[] = [];
/** 저장소들이 쓰는 열쇠. 아이폰 앱은 이 기록들을 아이폰 보관함에도 적어 둔다. */
export const STORE_KEYS: readonly string[] = keys;

const savers = new Set<(key: string) => void>();
/** 기록이 저장될 때마다 그 열쇠를 알린다. 돌려받은 함수를 부르면 그만 알린다. */
export function onSave(saver: (key: string) => void) {
  savers.add(saver);
  return () => void savers.delete(saver);
}

/** 이 기기의 localStorage에 저장하고, 바뀌면 화면을 다시 그리는 작은 저장소. */
function createStore<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const listeners = new Set<() => void>();
  let value: T | undefined;
  keys.push(key);

  const load = (): T => {
    try {
      const parsed = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
      return parsed.success ? parsed.data : initial;
    } catch {
      return initial;
    }
  };
  const get = () => (value ??= load());
  const notify = () => listeners.forEach((listener) => listener());

  // 다른 창이나 앱 틀이 저장소를 바꾸면 다시 읽는다. 화면이 보고 있지 않을 때도 듣는다.
  // 그러지 않으면 옛 값을 기억한 채로 고쳐서, 밖에서 바뀐 기록을 덮어쓴다.
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
      if (event.key !== key && event.key !== null) return;
      value = undefined;
      notify();
    });
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };

  return {
    get,
    update(change: (current: T) => T) {
      const next = change(get());
      if (next === value) return;
      value = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
        savers.forEach((saver) => saver(key));
      } catch {
        // 저장 공간이 막혀 있어도(비공개 모드 등) 읽기는 계속된다.
      }
      notify();
    },
    use: () => useSyncExternalStore(subscribe, get, () => initial),
  };
}

const settingsSchema = z.object({
  mode: z.enum(["page", "scroll"]),
  size: z.number().int().min(0).max(4),
  font: z.enum(["batang", "gothic"]).default("batang"),
});
export type ReaderSettings = z.infer<typeof settingsSchema>;

export const settingsStore = createStore<ReaderSettings>("meslap-web:settings", settingsSchema, {
  mode: "page",
  size: 1,
  font: "batang",
});

const positionSchema = z.object({
  slug: z.string(),
  id: z.string(),
  bookTitle: z.string(),
  title: z.string(),
  progress: z.number().min(0).max(1),
  /** 마지막으로 읽은 시각. 여러 기기 가운데 최근 것을 고를 때 쓴다. */
  at: z.number().default(0),
});
export type Place = z.infer<typeof positionSchema>;

const readingSchema = z.object({
  last: positionSchema.nullable(),
  /** 책별로 읽던 곳. 검색이나 내 기록에서 다른 책에 다녀와도 남는다. */
  places: z.record(z.string(), positionSchema).default({}),
  /** 책별로 끝까지 읽은 글의 id */
  finished: z.record(z.string(), z.array(z.string())),
});
export type Reading = z.infer<typeof readingSchema>;

export const readingStore = createStore<Reading>("meslap-web:reading", readingSchema, {
  last: null,
  places: {},
  finished: {},
});

export function markFinished(slug: string, id: string) {
  readingStore.update((current) => {
    const ids = current.finished[slug] ?? [];
    if (ids.includes(id)) return current;
    return { ...current, finished: { ...current.finished, [slug]: [...ids, id] } };
  });
}

/** 인터넷 없이 읽으려고 통째로 저장한 책의 slug */
export const savedBooksStore = createStore<string[]>("meslap-web:saved-books", z.array(z.string()), []);

const locationSchema = z.object({ unit: z.string(), offset: z.number().int().min(0) });
export type Location = z.infer<typeof locationSchema>;

const articleRefSchema = z.object({
  slug: z.string(),
  articleId: z.string(),
  bookTitle: z.string(),
  title: z.string(),
});
export type ArticleRef = z.infer<typeof articleRefSchema>;

export const MARK_COLORS = ["yellow", "green", "pink"] as const;

const markSchema = articleRefSchema.extend({
  id: z.string(),
  color: z.enum(MARK_COLORS),
  segments: z.array(z.object({ unit: z.string(), start: z.number(), end: z.number() })).min(1),
  text: z.string(),
  note: z.string(),
  createdAt: z.number(),
});
export type Mark = z.infer<typeof markSchema>;

const bookmarkSchema = articleRefSchema.extend({
  id: z.string(),
  location: locationSchema,
  excerpt: z.string(),
  createdAt: z.number(),
});
export type Bookmark = z.infer<typeof bookmarkSchema>;

const recordsSchema = z.object({ marks: z.array(markSchema), bookmarks: z.array(bookmarkSchema) });

export const recordsStore = createStore<z.infer<typeof recordsSchema>>("meslap-web:records", recordsSchema, {
  marks: [],
  bookmarks: [],
});

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function saveMark(mark: Mark) {
  recordsStore.update((current) => ({
    ...current,
    marks: current.marks.some(({ id }) => id === mark.id)
      ? current.marks.map((old) => (old.id === mark.id ? mark : old))
      : [...current.marks, mark],
  }));
}

export function removeMark(id: string) {
  recordsStore.update((current) => ({ ...current, marks: current.marks.filter((mark) => mark.id !== id) }));
}

export function addBookmark(bookmark: Bookmark) {
  recordsStore.update((current) => ({ ...current, bookmarks: [...current.bookmarks, bookmark] }));
}

export function removeBookmarks(ids: string[]) {
  recordsStore.update((current) => ({
    ...current,
    bookmarks: current.bookmarks.filter(({ id }) => !ids.includes(id)),
  }));
}

/** 글의 특정 위치를 여는 주소. 읽기 화면이 `at`을 읽고 그 쪽으로 이동한다. */
export function articleHref(slug: string, articleId: string, at?: Location) {
  return `/books/${slug}/${articleId}${at ? `?at=${at.unit}:${at.offset}` : ""}`;
}
