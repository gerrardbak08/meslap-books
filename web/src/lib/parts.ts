/** "칭의 — 의롭다 하심의 은혜"처럼 앞뒤를 띄운 줄표가 제목과 부제를 가른다. */
const DASH = /\s+[—–]\s+/;

export function splitTitle(title: string) {
  const [main = title, ...rest] = title.split(DASH);
  return { main, sub: rest.join(" ") };
}

export type TitlePiece = { role: "label" | "main" | "sub" | "gap"; text: string };

/** 글 제목("지침 1 | 성령의 해방 — 정죄함 없는 …")을 나눈다. 가르는 기호까지 담아, 이으면 원문 그대로다. */
export function titlePieces(title: string): TitlePiece[] {
  const [, label = "", bar = "", rest = title] = /^(.+?)(\s+\|\s+)(.+)$/.exec(title) ?? [];
  const dash = DASH.exec(rest);
  const pieces: TitlePiece[] = [
    { role: "label", text: label },
    { role: "gap", text: bar },
    { role: "main", text: dash ? rest.slice(0, dash.index) : rest },
    { role: "gap", text: dash?.[0] ?? "" },
    { role: "sub", text: dash ? rest.slice(dash.index + dash[0].length) : "" },
  ];
  return pieces.filter(({ text }) => text);
}

/** 책을 끊어 읽는 단위. 원고의 큰 묶음(chapters) 하나가 한 부다. */
export type Part = { number: number; title: string; ids: string[] };

export function partsOf(chapters: { title: string; articles: { id: string }[] }[]): Part[] {
  return chapters.map(({ title, articles }, index) => ({ number: index + 1, title, ids: articles.map(({ id }) => id) }));
}

/** 글이 몇 부의 몇 번째 편인지 */
export function placeIn(parts: Part[], id: string | undefined) {
  const part = parts.find(({ ids }) => id !== undefined && ids.includes(id));
  if (!part || id === undefined) return undefined;
  const count = part.ids.length;
  return { part, label: `${part.number}부 ${count === 1 ? "한 편" : `${count}편 중 ${part.ids.indexOf(id) + 1}편`}` };
}
