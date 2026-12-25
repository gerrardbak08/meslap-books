import { search, SEARCH_LIMIT, toIndex, type SearchIndex, type SearchResult, type SearchSource } from "@/lib/search";
import { IN_APP } from "@/lib/target";

export type Found = { total: number; results: SearchResult[] };

let index: Promise<SearchIndex> | undefined;

/** 앱에서는 함께 넣어 둔 검색 자료를 한 번만 읽어 둔다. 웹에서는 할 일이 없다. */
export function prepareFind() {
  if (!IN_APP) return;
  index ??= fetch("/search-index.json")
    .then(async (response) => {
      if (!response.ok) throw new Error(`search index ${response.status}`);
      return toIndex((await response.json()) as SearchSource);
    })
    .catch((error: unknown) => {
      index = undefined;
      throw error;
    });
  // 실패는 찾을 때 알린다.
  index.catch(() => {});
}

export async function find(query: string, signal: AbortSignal): Promise<Found> {
  if (IN_APP) {
    prepareFind();
    return search(await index!, query, SEARCH_LIMIT);
  }
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error(`search ${response.status}`);
  return (await response.json()) as Found;
}
