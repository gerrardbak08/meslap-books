import type { Bookmark, Mark, Place, Reading } from "@/lib/storage";

/**
 * 기기 간에 맞추는 기록 하나하나를 `종류/번호` 열쇠로 펼친 모양.
 * - mark/{id}, bookmark/{id}: 형광펜과 메모, 책갈피
 * - place/{책}: 읽던 곳, finished/{책}/{글}: 끝까지 읽은 글
 */
export type Entries = Record<string, unknown>;
/** data가 null이면 지워진 기록 */
export type Change = { key: string; data: unknown };

type Local = { reading: Reading; records: { marks: Mark[]; bookmarks: Bookmark[] } };

export function toEntries({ reading, records }: Local): Entries {
  return Object.fromEntries([
    ...records.marks.map((mark) => [`mark/${mark.id}`, mark]),
    ...records.bookmarks.map((bookmark) => [`bookmark/${bookmark.id}`, bookmark]),
    ...Object.entries(reading.places).map(([slug, place]) => [`place/${slug}`, place]),
    ...Object.entries(reading.finished).flatMap(([slug, ids]) => ids.map((id) => [`finished/${slug}/${id}`, true])),
  ]);
}

export function fromEntries(entries: Entries): Local {
  const local: Local = { reading: { last: null, places: {}, finished: {} }, records: { marks: [], bookmarks: [] } };
  for (const [key, data] of Object.entries(entries)) {
    const [kind, slug = "", id = ""] = key.split("/");
    if (kind === "mark") local.records.marks.push(data as Mark);
    if (kind === "bookmark") local.records.bookmarks.push(data as Bookmark);
    if (kind === "place") local.reading.places[slug] = data as Place;
    if (kind === "finished") (local.reading.finished[slug] ??= []).push(id);
  }
  // 겹친 형광펜은 나중 것이 위에 보이므로 만든 순서를 지킨다.
  local.records.marks.sort((a, b) => a.createdAt - b.createdAt);
  local.records.bookmarks.sort((a, b) => a.createdAt - b.createdAt);
  local.reading.last =
    Object.values(local.reading.places).sort((a, b) => b.at - a.at)[0] ?? null;
  return local;
}

/** 서버를 거치면 항목 순서가 바뀔 수 있어 순서와 상관없이 비교한다. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.entries(a);
  return left.length === Object.keys(b).length && left.every(([key, value]) => same(value, (b as Entries)[key]));
}

function newer(key: string, local: unknown, remote: unknown) {
  if (!key.startsWith("place/")) return local;
  return (remote as Place).at > (local as Place).at ? remote : local;
}

/**
 * 지난번에 맞춘 상태(base)와 견주어 이 기기와 다른 기기의 변경을 합친다.
 * 한쪽만 바꿨으면 그쪽을, 한쪽은 지우고 한쪽은 고쳤으면 고친 쪽을 남긴다.
 * 둘 다 고쳤으면 읽던 곳은 더 최근 것, 나머지는 이 기기의 것을 남긴다.
 */
export function merge(base: Entries, local: Entries, remote: Change[]): { merged: Entries; push: Change[] } {
  const incoming = new Map(remote.map(({ key, data }) => [key, data]));
  const merged: Entries = {};
  const push: Change[] = [];

  for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...incoming.keys()])) {
    const mine = local[key] ?? null;
    const before = base[key] ?? null;
    const theirs = incoming.has(key) ? incoming.get(key) : before;

    let result: unknown;
    if (same(mine, before)) result = theirs;
    else if (same(theirs, before)) result = mine;
    else result = mine === null || theirs === null ? (mine ?? theirs) : newer(key, mine, theirs);

    if (result !== null) merged[key] = result;
    if (!same(result, theirs)) push.push({ key, data: result });
  }
  return { merged, push };
}
