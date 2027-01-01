import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { partsOf, placeIn, splitTitle, titlePieces } from "../src/lib/parts.ts";

const content = async (file) => JSON.parse(await readFile(new URL(`../content/${file}`, import.meta.url), "utf8"));
const books = await Promise.all((await content("catalog.json")).map(({ slug }) => content(`books/${slug}.json`)));

test("부 제목을 제목과 부제로 나눈다", () => {
  assert.deepEqual(splitTitle("칭의 — 의롭다 하심의 은혜"), { main: "칭의", sub: "의롭다 하심의 은혜" });
  assert.deepEqual(splitTitle("주기도문 강해"), { main: "주기도문 강해", sub: "" });
  // 낱말 속의 줄표는 나누는 자리가 아니다.
  assert.deepEqual(splitTitle("요한복음 1—3장"), { main: "요한복음 1—3장", sub: "" });
});

test("글 제목에서 차례 이름, 제목, 부제를 가려낸다", () => {
  const roles = (title) => titlePieces(title).filter(({ role }) => role !== "gap").map(({ role, text }) => [role, text]);
  assert.deepEqual(roles("지침 1 | 성령의 해방 — 정죄함 없는 생명의 성령의 법"), [
    ["label", "지침 1"],
    ["main", "성령의 해방"],
    ["sub", "정죄함 없는 생명의 성령의 법"],
  ]);
  assert.deepEqual(roles("제1비결 | 성령의 분별 지혜를 훈련하라"), [
    ["label", "제1비결"],
    ["main", "성령의 분별 지혜를 훈련하라"],
  ]);
  assert.deepEqual(roles("중생 — 영적 생명의 탄생"), [["main", "중생"], ["sub", "영적 생명의 탄생"]]);
  assert.deepEqual(roles("기도의 본질"), [["main", "기도의 본질"]]);
});

test("나눈 글 제목을 이으면 모든 책의 제목이 원문 그대로다", () => {
  for (const { chapters } of books) {
    for (const { title } of chapters.flatMap(({ articles }) => articles)) {
      assert.equal(titlePieces(title).map(({ text }) => text).join(""), title);
      assert.ok(titlePieces(title).some(({ role, text }) => role === "main" && text.trim()), title);
    }
  }
});

test("글이 몇 부의 몇 번째 편인지 알려 준다", () => {
  const parts = partsOf([
    { title: "가", articles: [{ id: "1" }, { id: "2" }] },
    { title: "나 — 다", articles: [{ id: "3" }, { id: "4" }, { id: "5" }] },
  ]);
  assert.deepEqual(parts[1], { number: 2, title: "나 — 다", ids: ["3", "4", "5"] });
  assert.equal(placeIn(parts, "4").label, "2부 3편 중 2편");
  assert.equal(placeIn(parts, "4").part, parts[1]);
  assert.equal(placeIn(parts, "없음"), undefined);
  assert.equal(placeIn(parts, undefined), undefined);
});

test("편이 하나뿐인 부는 몇 편 중인지 세지 않는다", () => {
  assert.equal(placeIn(partsOf([{ title: "가", articles: [{ id: "1" }] }]), "1").label, "1부 한 편");
});
