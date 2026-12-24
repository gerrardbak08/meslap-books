import type { BookMeta } from "@/lib/books";

export type ShelfKind = "life" | "community" | "doctrine";

const SHELVES: { kind: ShelfKind; title: string; matches: (series: string) => boolean }[] = [
  { kind: "life", title: "복된 삶", matches: (s) => s.startsWith("복된 삶") },
  { kind: "community", title: "복된 교회와 가정", matches: (s) => /^복된 (교회|가정)/.test(s) },
  { kind: "doctrine", title: "조직신학", matches: () => true },
];

export function shelfKind(series: string): ShelfKind {
  return SHELVES.find((shelf) => shelf.matches(series))!.kind;
}

export function groupByShelf(books: BookMeta[]) {
  return SHELVES.map(({ kind, title }) => ({
    kind,
    title,
    books: books.filter((book) => shelfKind(book.series) === kind),
  }));
}
