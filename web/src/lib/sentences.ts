export type Sentence = { start: number; end: number };

/** 문장이 끝나는 자리: 마침표와 닫는 따옴표, 그 뒤의 빈칸까지 */
const END = /[.?!]["”’')\]]*\s+/g;
/** 마침표가 있어도 문장이 끝나지 않는 자리: "1.", "Q.", "Q2.", 말줄임표 */
const NOT_END = /(?:^|\s)["“‘(]*(?:[A-Z]?\d{1,4}|[A-Z])\.\s+$|(?:\.\.|…)\.?["”’)]*\s+$/;

/** 글을 문장으로 나눈다. 나눈 것을 이으면 원문과 같아, 형광펜과 책갈피의 글자 위치가 밀리지 않는다. */
export function sentencesOf(text: string): Sentence[] {
  const sentences: Sentence[] = [];
  let start = 0;
  for (const match of text.matchAll(END)) {
    const end = match.index + match[0].length;
    // 뒤에 괄호가 오면 대개 그 문장의 출처다.
    if (end === text.length || text[end] === "(" || NOT_END.test(text.slice(start, end))) continue;
    sentences.push({ start, end });
    start = end;
  }
  return [...sentences, { start, end: text.length }];
}
