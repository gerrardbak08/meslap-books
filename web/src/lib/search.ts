import type { Block } from "@/lib/books";

type SearchableArticle = { id: string; title: string; blocks: Block[] };
type SearchableBook = { slug: string; title: string; chapters: { articles: SearchableArticle[] }[] };

export type SearchResult = {
  slug: string;
  id: string;
  bookTitle: string;
  title: string;
  /** 본문에서 처음 나오는 곳. 제목에만 있으면 null */
  hit: { unit: string; offset: number; before: string; match: string; after: string } | null;
  matches: number;
};

type Article = Omit<SearchResult, "hit" | "matches">;
type Unit = { unit: string; text: string; squashed: string };
type Entry = Article & { squashedTitle: string; units: Unit[] };
export type SearchIndex = Entry[];
export type SearchSource = (Article & { units: [unit: string, text: string][] })[];

export const SEARCH_LIMIT = 50;
export const MAX_QUERY = 100;
const SNIPPET_BEFORE = 24;
const SNIPPET_AFTER = 60;

/** 띄어쓰기와 대소문자가 달라도 찾도록 맞춘다. 글자 수는 공백만큼만 줄어든다. */
export function squash(text: string) {
  return text.replace(/\s/g, "").replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

/** 공백을 뺀 위치를 원문 위치로 되돌린다. */
export function originalOffset(text: string, squashedOffset: number) {
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i]!)) continue;
    if (seen === squashedOffset) return i;
    seen++;
  }
  return text.length;
}

export function blockUnits(block: Block, index: number): { unit: string; text: string }[] {
  if (block.t === "list") return block.items.map((text, item) => ({ unit: `${index}.${item}`, text }));
  return [{ unit: `${index}`, text: block.c }];
}

/** 기기에서 찾을 때 보내는 자료. 원문만 담아 작게 보내고, 받은 쪽에서 색인으로 만든다. */
export function buildSource(books: SearchableBook[]): SearchSource {
  return books.flatMap((book) =>
    book.chapters.flatMap((chapter) =>
      chapter.articles.map((article) => ({
        slug: book.slug,
        id: article.id,
        bookTitle: book.title,
        title: article.title,
        units: article.blocks.flatMap(blockUnits).map(({ unit, text }): [string, string] => [unit, text]),
      })),
    ),
  );
}

export function toIndex(source: SearchSource): SearchIndex {
  return source.map(({ units, ...article }) => ({
    ...article,
    squashedTitle: squash(article.title),
    units: units.map(([unit, text]) => ({ unit, text, squashed: squash(text) })),
  }));
}

export const buildIndex = (books: SearchableBook[]) => toIndex(buildSource(books));

function countIn(text: string, needle: string) {
  return text.split(needle).length - 1;
}

export function search(index: SearchIndex, query: string, limit: number) {
  const needle = squash(query);
  if (!needle) return { total: 0, results: [] };

  const found = index.flatMap((entry) => {
    const inTitle = entry.squashedTitle.includes(needle);
    const first = entry.units.find((unit) => unit.squashed.includes(needle));
    if (!inTitle && !first) return [];

    let hit: SearchResult["hit"] = null;
    if (first) {
      const at = first.squashed.indexOf(needle);
      const start = originalOffset(first.text, at);
      const end = originalOffset(first.text, at + needle.length - 1) + 1;
      const from = Math.max(0, start - SNIPPET_BEFORE);
      const to = Math.min(first.text.length, end + SNIPPET_AFTER);
      hit = {
        unit: first.unit,
        offset: start,
        before: (from > 0 ? "…" : "") + first.text.slice(from, start),
        match: first.text.slice(start, end),
        after: first.text.slice(end, to) + (to < first.text.length ? "…" : ""),
      };
    }
    const matches = entry.units.reduce((sum, unit) => sum + countIn(unit.squashed, needle), 0);
    const { slug, id, bookTitle, title } = entry;
    return [{ inTitle, result: { slug, id, bookTitle, title, hit, matches } }];
  });

  found.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || b.result.matches - a.result.matches);
  return { total: found.length, results: found.slice(0, limit).map(({ result }) => result) };
}
