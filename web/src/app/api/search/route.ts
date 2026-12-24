import { getBook, getCatalog } from "@/lib/books";
import { buildIndex, search, type SearchIndex } from "@/lib/search";

const LIMIT = 50;
const MAX_QUERY = 100;

let indexPromise: Promise<SearchIndex> | undefined;

async function loadIndex() {
  const books = await Promise.all((await getCatalog()).map(({ slug }) => getBook(slug)));
  return buildIndex(books.filter((book) => book !== null));
}

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").slice(0, MAX_QUERY);
  indexPromise ??= loadIndex().catch((error) => {
    indexPromise = undefined;
    throw error;
  });
  return Response.json(search(await indexPromise, query, LIMIT), {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=86400" },
  });
}
