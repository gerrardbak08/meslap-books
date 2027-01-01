import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { openingOf, readingOrder, refPrefix, rolesOf, verseNumbers } from "../src/lib/roles.ts";

const content = async (file) => JSON.parse(await readFile(new URL(`../content/${file}`, import.meta.url), "utf8"));
const books = await Promise.all((await content("catalog.json")).map(({ slug }) => content(`books/${slug}.json`)));
const articles = books.flatMap(({ chapters }) => chapters.flatMap((chapter) => chapter.articles));

const roles = (...lines) => rolesOf(lines.map(([t, c]) => ({ t, c })));

test("출처 다음 줄은 말씀이다", () => {
  assert.deepEqual(roles(["h3", "요한복음 3:16"], ["p", "16 하나님이 세상을 이처럼 사랑하사"], ["p", "우리는 사랑을 받았습니다."]), [
    "ref",
    "verse",
    "body",
  ]);
  assert.deepEqual(roles(["p", "로마서 8:15-16, 표준새번역"], ["p", "15 여러분은 또다시 두려움에 빠뜨리는"]), ["ref", "verse"]);
  assert.deepEqual(roles(["h3", "오늘의 말씀 | 로마서 8:5-8"], ["p", "5 육신을 따르는 자는"]), ["ref", "verse"]);
  // 출처 다음에 말씀이 작은 제목으로 적힌 원고도 있다.
  assert.deepEqual(roles(["p", "창세기 1:1"], ["h3", "태초에 하나님이 천지를 창조하시니라"]), ["ref", "verse"]);
});

test("출처 다음이라도 풀이나 짧은 낱말은 말씀으로 보지 않는다", () => {
  assert.deepEqual(roles(["p", "요한복음 4:24"], ["p", "하나님은 물질적인 존재가 아니다."]), ["ref", "body"]);
  assert.deepEqual(roles(["p", "로마서 8장 12절"], ["p", "바울은 강력한 접속사를 사용합니다."]), ["ref", "body"]);
  assert.deepEqual(roles(["p", "마태복음 7:24~27"], ["p", "건물"]), ["ref", "body"]);
  assert.deepEqual(roles(["p", "신명기 18:21-22"], ["h3", "2. 신약의 사도적 영감과 그 증거"]), ["ref", "sub"]);
  // 요즘 말로 옮긴 성경은 "습니다"로 끝나도 말씀이다.
  assert.deepEqual(roles(["p", "사도행전 17:25, 새번역"], ["p", "사람의 손으로 섬김을 받으시는 것이 아닙니다."]), ["ref", "verse"]);
  // 말씀은 "나이다"로 끝나기도 한다.
  assert.deepEqual(roles(["p", "시편 119:71"], ["p", "고난당한 것이 내게 유익이라 배우게 되었나이다."]), ["ref", "verse"]);
});

test("말씀이 먼저 나오고 출처가 뒤에 붙으면 앞줄이 말씀이다", () => {
  assert.deepEqual(roles(["pq", "“나는 스스로 있는 자니라”"], ["p", "출애굽기 3:14"], ["p", "하나님은 스스로 계신다고 말씀하셨다"]), [
    "verse",
    "ref",
    "body",
  ]);
  // 이미 앞의 출처에 딸린 말씀이면, 그 뒤의 출처는 새 말씀을 연다.
  assert.deepEqual(roles(["p", "마태복음 18:20"], ["pq", "“두세 사람이 내 이름으로 모인 곳에는”"], ["p", "히브리서 11:6"], ["pq", "“믿음이 없이는 기쁘시게 하지 못하나니”"]), [
    "ref",
    "verse",
    "ref",
    "verse",
  ]);
  assert.deepEqual(roles(["pq", "“기도 외에 다른 것으로는”"], ["p", "마가복음 9:28-29"], ["p", "28 집에 들어가시매"]), ["verse", "ref", "verse"]);
  // 목사님의 말은 뒤에 출처가 와도 말씀이 아니다.
  assert.deepEqual(roles(["pq", "“무덤은 예수님을 붙잡지 못했습니다.”"], ["p", "고린도전서 15:20-22"]), ["body", "ref"]);
});

test("여러 줄로 나뉜 말씀은 절 번호가 이어지는 동안 말씀이다", () => {
  assert.deepEqual(
    roles(
      ["p", "마태복음 25:31, 41"],
      ["p", "31 인자가 자기 영광으로 모든 천사와 함께 올 때에"],
      ["p", "41 또 왼편에 있는 자들에게 이르시되 나를 떠나"],
      ["p", "5 시험에 들기 전, 시험에 들었을 때 깨어 기도하라"],
    ),
    ["ref", "verse", "verse", "body"],
  );
  // 번호가 이어져도 짧으면 글의 차례다.
  assert.deepEqual(roles(["p", "이사야 61:1"], ["p", "1 주 여호와의 영이 내게 내리셨으니"], ["p", "2 그리스도의 세 직분"]), [
    "ref",
    "verse",
    "number",
  ]);
});

test("블로그 머리글은 보이지 않게 한다", () => {
  assert.deepEqual(roles(["h3", "박상혁 목사와 함께하는 신학 산책"], ["h3", "본문 |"], ["p", "글"]), ["skip", "skip", "body"]);
});

test("큰제목이 셋 넘게 이어지면 차례로 본다", () => {
  assert.deepEqual(roles(["h2", "가"], ["h2", "나"], ["h2", "다"], ["p", "글"], ["h2", "라"], ["p", "글"]), [
    "outline",
    "outline",
    "outline",
    "body",
    "heading",
    "body",
  ]);
  assert.deepEqual(roles(["h2", "가"], ["h2", "나"], ["p", "글"]), ["heading", "heading", "body"]);
});

test("제목 자리에 놓인 긴 문장은 제목 모양으로 그리지 않는다", () => {
  assert.deepEqual(roles(["h2", "긴 문장 ".repeat(20)]), ["lead"]);
});

test("절 번호가 놓인 자리만 찾고, 본문에 섞인 다른 숫자는 두고 간다", () => {
  const text = "13 그가 40 일을 보내고 14 이르시되 15 때가 찼고";
  assert.deepEqual(verseNumbers(text).map(({ start, end }) => text.slice(start, end)), ["13 ", "14 ", "15 "]);
  assert.deepEqual(verseNumbers("번호 없는 말씀 3 가지"), []);
  assert.deepEqual(verseNumbers("“1 그러므로 2 이는"), [{ start: 1, end: 3 }, { start: 8, end: 10 }]);
});

test("숨기는 줄은 모든 책에서 블로그 머리글뿐이다", () => {
  const hidden = new Set();
  for (const { blocks } of articles) {
    rolesOf(blocks).forEach((role, i) => role === "skip" && hidden.add(blocks[i].c.replace(/\s+/g, " ").trim()));
  }
  for (const line of hidden) assert.match(line, /^(박상혁 목사와 함께 ?하는 .{1,20}|본문 ?[|｜ㅣ│∣]?)$/);
});

test("모든 책에서 목사님의 글(습니다, 것이다)을 말씀으로 그리지 않는다", () => {
  for (const { id, blocks } of articles) {
    const found = rolesOf(blocks);
    assert.equal(found.length, blocks.length);
    found.forEach((role, i) => {
      const modern = i > 0 && /번역$|성경$/.test(blocks[i - 1].c ?? "");
      if (role === "verse" && !modern) assert.doesNotMatch(blocks[i].c, /니다[.!?”"\s]*$|(?:것이|않는|않았|하신)다\.$/, `${id} ${i}`);
    });
  }
});

test("번호가 붙은 짧은 줄은 작은 제목이다", () => {
  assert.deepEqual(roles(["p", "1 계획"], ["p", "글입니다."], ["p", "3 교제의 유익은 무엇인가?"], ["p", "글입니다."]), ["number", "body", "number", "body"]);
  // 문장, 말씀 조각, 세는 말은 제목이 아니다.
  for (const line of ["1 우리는 연약하다", "4 교회에서 하고 싶은 사역을 적어보세요", "5 장래 일을", "1 데나리온 : 하루 품삯", "100점", "2008년 한 달 기도 이후", "3 " + "긴 줄 ".repeat(10)]) {
    assert.deepEqual(roles(["p", line]), ["body"], line);
  }
});

test("출처는 말씀 뒤에 보여 준다", () => {
  assert.deepEqual(readingOrder(["ref", "verse", "verse", "body"]), [1, 2, 0, 3]);
  assert.deepEqual(readingOrder(["ref", "verse", "ref", "verse"]), [1, 0, 3, 2]);
  // 말씀이 먼저 나온 원고는 그대로 둔다.
  assert.deepEqual(readingOrder(["verse", "ref", "verse"]), [0, 1, 2]);
  assert.deepEqual(readingOrder(["ref", "body", "ref"]), [0, 1, 2]);
});

test("글을 여는 말씀은 첫 쪽에 둔다", () => {
  const opening = (...lines) => openingOf(lines.map(([t, c]) => ({ t, c, ref: "" })), rolesOf(lines.map(([t, c]) => ({ t, c }))));
  const ref = ["p", "요한복음 3:16"];
  const verse = ["p", "16 하나님이 세상을 이처럼 사랑하사"];
  assert.equal(opening(ref, verse, ["p", "글"]), 2);
  assert.equal(opening(["h3", "박상혁 목사와 함께하는 신학 산책"], ref, verse, ["p", "글"]), 3);
  assert.equal(opening(["scripture", "말씀"], ["p", "글"]), 1);
  assert.equal(opening(["p", "글"], ref, verse), 0);
  assert.equal(opening(ref, ["p", "글"]), 0);
});

test("출처 앞의 머리말은 화면에서 뺀다", () => {
  assert.equal(refPrefix("본문 | 로마서 8:5"), "본문 | ");
  assert.equal(refPrefix("로마서 8:5"), "");
});
