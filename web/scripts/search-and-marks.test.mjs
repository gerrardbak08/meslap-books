import assert from "node:assert/strict";
import test from "node:test";
import { splitByMarks } from "../src/lib/marks.ts";
import { buildIndex, buildSource, originalOffset, search, toIndex } from "../src/lib/search.ts";

const article = (id, title, ...texts) => ({ id, title, blocks: texts.map((c) => ({ t: "p", c })) });
const books = [
  {
    slug: "a",
    title: "책",
    chapters: [
      {
        articles: [
          article("1", "기도", "우리는 성령 충만을 구합니다.", "성령충만은 은혜입니다."),
          article("2", "성령 충만한 교회", "교회는 주님의 몸입니다."),
          { id: "3", title: "목록", blocks: [{ t: "list", items: ["첫째", "둘째 은혜와 Grace"] }] },
        ],
      },
    ],
  },
];
const index = buildIndex(books);

test("띄어쓰기가 달라도 찾고, 제목에 있는 글을 먼저 보여 준다", () => {
  for (const query of ["성령충만", "성령 충만", " 성 령충만 "]) {
    const { total, results } = search(index, query, 10);
    assert.equal(total, 2);
    assert.deepEqual(results.map((r) => r.id), ["2", "1"]);
    assert.equal(results[0].hit, null);
    assert.equal(results[1].matches, 2);
    assert.deepEqual(results[1].hit, {
      unit: "0", offset: 4, before: "우리는 ", match: "성령 충만", after: "을 구합니다.",
    });
  }
});

test("목록 항목의 위치와 영어 대소문자를 처리한다", () => {
  const { hit } = search(index, "GRACE", 10).results[0];
  assert.equal(hit.unit, "0.1");
  assert.equal(hit.match, "Grace");
});

test("빈 검색어와 개수 제한", () => {
  assert.deepEqual(search(index, "   ", 10), { total: 0, results: [] });
  const limited = search(index, "은혜", 1);
  assert.equal(limited.total, 2);
  assert.equal(limited.results.length, 1);
});

test("정규식 기호를 글자 그대로 찾는다", () => {
  assert.equal(search(index, ".*", 10).total, 0);
});

test("기기로 보내는 검색 자료에는 원문만 담는다", () => {
  assert.deepEqual(buildSource(books)[2], {
    slug: "a", id: "3", bookTitle: "책", title: "목록", units: [["0.0", "첫째"], ["0.1", "둘째 은혜와 Grace"]],
  });
});

test("기기가 받은 자료로 만든 색인은 책으로 바로 만든 색인과 같다", () => {
  const received = JSON.parse(JSON.stringify(buildSource(books)));
  assert.deepEqual(toIndex(received), index);
});

test("공백을 뺀 위치를 원문 위치로 되돌린다", () => {
  assert.equal(originalOffset(" 가 나", 1), 3);
});

const mark = (id, start, end, unit = "0") => ({ id, color: "yellow", segments: [{ unit, start, end }] });

test("형광펜이 글자를 바꾸지 않고, 겹치면 나중 것이 보인다", () => {
  const text = "가나다라마바";
  const pieces = splitByMarks("0", text, [mark("a", 1, 4), mark("b", 3, 5), mark("c", 0, 2, "9")]);
  assert.equal(pieces.map((p) => p.text).join(""), text);
  assert.deepEqual(pieces.map((p) => [p.text, p.mark?.id]), [
    ["가", undefined], ["나다", "a"], ["라", "b"], ["마", "b"], ["바", undefined],
  ]);
});

test("본문이 짧아져도 넘치는 형광펜 때문에 깨지지 않는다", () => {
  assert.deepEqual(splitByMarks("0", "가나", [mark("a", 1, 9)]).map((p) => p.text), ["가", "나"]);
});
