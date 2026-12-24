import type { BookMeta } from "@/lib/books";

const DOCTRINE = "조직신학";

export function groupByShelf(books: BookMeta[]) {
  const isDoctrine = ({ series }: BookMeta) => series.startsWith(DOCTRINE);
  return [
    { title: "복된 삶, 교회, 가정", books: books.filter((book) => !isDoctrine(book)) },
    { title: DOCTRINE, books: books.filter(isDoctrine) },
  ];
}
