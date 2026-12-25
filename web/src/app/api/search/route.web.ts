import { getBooks } from "@/lib/books";
import { buildIndex, MAX_QUERY, search, SEARCH_LIMIT, type SearchIndex } from "@/lib/search";

let indexPromise: Promise<SearchIndex> | undefined;

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").slice(0, MAX_QUERY);
  indexPromise ??= getBooks()
    .then(buildIndex)
    .catch((error) => {
      indexPromise = undefined;
      throw error;
    });
  return Response.json(search(await indexPromise, query, SEARCH_LIMIT), {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=86400" },
  });
}
