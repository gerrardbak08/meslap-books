import type { Block } from "@/lib/books";

/**
 * 블로그 원고의 줄은 종류(h2, h3, p…)와 쓰임이 다를 때가 많다. 화면에 그릴 때 어떤 줄인지 가려 준다.
 * 글자와 순서는 바꾸지 않는다. 가려내지 못한 줄은 보통 글(body)로 둔다.
 */
export type Role = "skip" | "ref" | "verse" | "outline" | "heading" | "sub" | "number" | "lead" | "body";

/** 글마다 되풀이되는 블로그 머리글 */
const BANNER = /^(박상혁 목사와 함께 ?하는 .*|본문 ?[|｜ㅣ│∣]?)$/;
/** 성경 출처만 적힌 줄: "요한복음 3:16", "오늘의 말씀 | 로마서 8:5-8", "로마서 8장 12절", "로마서 8:15-16, 표준새번역" */
const REF =
  /^(?:(?:본문|성경 ?읽기 본문|오늘의 말씀) ?[|｜ㅣ│∣] ?)?(?:[가-힣]+ ?)?[가-힣]+(?:[1-3]서)? ?\d+(?:장 ?|:)[\d\s,\-–~:;절]+(?:, ?(?:개역(?: ?개정| ?한글)?|공동번역|표준 ?새번역|새번역|현대인의 성경|쉬운성경|KJV|NIV))?$/;
/** 목사님의 글은 "습니다"나 "것이다."로 끝난다. 개역개정 말씀은 "니라", "나이다"로 끝난다. */
const NARRATION = /(?:니다|(?<!나|니|로소|리)이다|[^이]다)[.!?]["”’)\s]*$|니다["”’)\s]*$/;
/** 요즘 말로 옮긴 성경은 말씀도 "습니다"로 끝난다. */
const MODERN = /(?:번역|현대인의 성경|쉬운성경)$/;
/** 이보다 짧으면 출처 다음에 와도 말씀이 아니라 표나 차례의 낱말이다. */
const SHORTEST_VERSE = 10;
/** 절 번호가 이어지는 다음 줄은 더 길어야 말씀으로 본다. "2 그리스도의 세 직분" 같은 차례가 섞여 있다. */
const SHORTEST_NEXT_VERSE = 20;
/** 제목 자리에 놓였어도 이보다 길면 문장이다. */
const LONGEST_HEADING = 60;
/** 번호가 붙은 짧은 줄은 작은 제목이다: "1 계획", "3 교제의 유익은 무엇인가?". 문장이나 말씀 조각("5 장래 일을"), 세는 말("1 데나리온")은 아니다. */
const NUMBERED = /^\d{1,2} (?!(?:데나리온|년|월|일|장|절|명|개|번|시)(?: |$)).{1,24}(?<![다요을를은는고며][.!?]?)$/;

const startNumber = (text: string) => /^["“]?(\d+) /.exec(text)?.[1];

export function rolesOf(blocks: Block[]): Role[] {
  const text = (i: number) => {
    const block = blocks[i];
    return block && "c" in block ? block.c.replace(/\s+/g, " ").trim() : "";
  };
  const type = (i: number) => blocks[i]?.t;
  const isRef = (i: number) => type(i) !== "scripture" && REF.test(text(i));
  const isVerse = (i: number) =>
    type(i) !== "h2" &&
    !(type(i) === "h3" && /^\d+\./.test(text(i))) &&
    (MODERN.test(text(i - 1)) || !NARRATION.test(text(i))) &&
    (startNumber(text(i)) !== undefined || text(i).length >= SHORTEST_VERSE);

  /** 큰제목이 셋 넘게 이어지면 제목이 아니라 글의 차례다. */
  const isOutline = (i: number) => {
    let first = i;
    let last = i;
    while (type(first - 1) === "h2" && !isRef(first - 1)) first--;
    while (type(last + 1) === "h2" && !isRef(last + 1)) last++;
    return last - first >= 2;
  };

  const roles: Role[] = [];
  /** 말씀이 먼저 나와, 뒤에 올 출처가 그 말씀에 딸린다. */
  let awaitingRef = false;
  /** 지금 이어지는 말씀에서 마지막으로 나온 절 번호 */
  let lastVerse = NaN;
  blocks.forEach((block, i) => {
    const before = roles[i - 1];
    const line = text(i);
    const continues =
      block.t === "p" && line.length >= SHORTEST_NEXT_VERSE && Number(startNumber(line)) > lastVerse && isVerse(i);

    if (block.t === "list" || block.t === "scripture") roles.push("body");
    else if (BANNER.test(line)) roles.push("skip");
    else if (isRef(i)) roles.push("ref");
    else if (before === "ref" && (!awaitingRef || startNumber(line)) && isVerse(i)) roles.push("verse");
    else if (before === "verse" && continues) roles.push("verse");
    else if (block.t === "pq" && isRef(i + 1) && isVerse(i)) roles.push("verse");
    else if (block.t === "h2" && isOutline(i)) roles.push("outline");
    else if (block.t === "h2" || block.t === "h3") {
      roles.push(line.length > LONGEST_HEADING ? "lead" : block.t === "h2" ? "heading" : "sub");
    } else if (block.t === "lead") roles.push("lead");
    else roles.push(block.t === "p" && NUMBERED.test(line) ? "number" : "body");

    if (roles[i] === "verse") {
      lastVerse = lastNumber(line);
      awaitingRef = before !== "ref" && before !== "verse" && block.t === "pq";
    } else if (roles[i] !== "ref") awaitingRef = false;
  });
  return roles;
}

/** 화면에 그릴 줄의 차례. 종이책처럼 출처를 말씀 뒤에 둔다. */
export function readingOrder(roles: Role[]): number[] {
  const order: number[] = [];
  for (let i = 0; i < roles.length; i++) {
    let end = i + 1;
    while (roles[end] === "verse") end++;
    const verses = Array.from({ length: end - i - 1 }, (_, step) => i + 1 + step);
    if (roles[i] === "ref") order.push(...verses, i);
    else if (roles[i] === "verse") {
      // 말씀이 먼저 나왔으면 뒤의 출처까지 원고 차례대로 둔다.
      order.push(i, ...verses);
      if (roles[end] === "ref") order.push(end++);
    } else {
      order.push(i);
      continue;
    }
    i = end - 1;
  }
  return order;
}

/** 글을 여는 말씀이 끝나는 자리. 첫 쪽에는 제목과 이 말씀만 둔다. 말씀으로 열지 않는 글은 0이다. */
export function openingOf(blocks: Block[], roles: Role[]): number {
  const first = roles.findIndex((role) => role !== "skip");
  if (blocks[first]?.t === "scripture") return first + 1;
  let end = first;
  while (roles[end] === "ref" || roles[end] === "verse") {
    // 두 번째 출처부터는 새 말씀이다.
    if (roles[end] === "ref" && roles.slice(first, end).includes("ref")) break;
    end++;
  }
  return roles.slice(first, end).includes("verse") ? end : 0;
}

/** 출처 앞에 붙은 "본문 |" 같은 머리말 */
export function refPrefix(text: string) {
  return /^.*?[|｜ㅣ│∣]\s*/.exec(text)?.[0] ?? "";
}

function lastNumber(text: string) {
  const last = verseNumbers(text).at(-1);
  return last ? Number.parseInt(text.slice(last.start, last.end)) : NaN;
}

/** 이어지는 절 번호가 놓인 자리. 본문에 섞인 다른 숫자는 건드리지 않는다. */
export function verseNumbers(text: string): { start: number; end: number }[] {
  const first = startNumber(text);
  if (!first) return [];
  const found: { start: number; end: number }[] = [];
  let position = 0;
  for (let number = Number(first); ; number++) {
    const match = new RegExp(`(?<=^|[\\s"“])${number} `).exec(text.slice(position));
    if (!match) return found;
    const start = position + match.index;
    // 번호 뒤의 빈칸까지 묶어 작게 쓴다.
    found.push({ start, end: start + String(number).length + 1 });
    position = start + match[0].length;
  }
}
