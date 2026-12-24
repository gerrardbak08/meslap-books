export type Segment = { unit: string; start: number; end: number };
export type MarkLike = { id: string; color: string; segments: Segment[] };
export type Piece = { text: string; mark?: { id: string; color: string } };

/** 한 문단의 글자를 형광펜 경계에서 자른다. 겹치면 나중에 칠한 것이 보인다. */
export function splitByMarks(unit: string, text: string, marks: MarkLike[]): Piece[] {
  const here = marks.flatMap(({ id, color, segments }) =>
    segments
      .filter((segment) => segment.unit === unit)
      .map(({ start, end }) => ({ id, color, start, end: Math.min(end, text.length) })),
  );
  if (here.length === 0) return [{ text }];

  const cuts = [...new Set([0, text.length, ...here.flatMap(({ start, end }) => [start, end])])]
    .filter((cut) => cut >= 0 && cut <= text.length)
    .sort((a, b) => a - b);

  return cuts.slice(0, -1).map((from, i) => {
    const to = cuts[i + 1]!;
    const top = here.findLast(({ start, end }) => start <= from && end >= to);
    return { text: text.slice(from, to), ...(top && { mark: { id: top.id, color: top.color } }) };
  });
}
