import { getBooks } from "@/lib/books";
import { buildSource } from "@/lib/search";

// 앱에는 서버가 없으므로, 앱을 만들 때 검색 자료를 파일 하나로 만들어 함께 넣는다.
export const dynamic = "force-static";

export async function GET() {
  return Response.json(buildSource(await getBooks()));
}
