"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";

/** 이 기기의 localStorage에 저장하고, 바뀌면 화면을 다시 그리는 작은 저장소. */
function createStore<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const listeners = new Set<() => void>();
  let value: T | undefined;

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

  const onStorage = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return;
    value = undefined;
    notify();
  };
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) window.addEventListener("storage", onStorage);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", onStorage);
    };
  };

  return {
    get,
    update(change: (current: T) => T) {
      const next = change(get());
      if (next === value) return;
      value = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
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

const readingSchema = z.object({
  last: z
    .object({
      slug: z.string(),
      id: z.string(),
      bookTitle: z.string(),
      title: z.string(),
      progress: z.number().min(0).max(1),
    })
    .nullable(),
  /** 책별로 끝까지 읽은 글의 id */
  finished: z.record(z.string(), z.array(z.string())),
});
export type Reading = z.infer<typeof readingSchema>;

export const readingStore = createStore<Reading>("meslap-web:reading", readingSchema, {
  last: null,
  finished: {},
});

export function markFinished(slug: string, id: string) {
  readingStore.update((current) => {
    const ids = current.finished[slug] ?? [];
    if (ids.includes(id)) return current;
    return { ...current, finished: { ...current.finished, [slug]: [...ids, id] } };
  });
}
