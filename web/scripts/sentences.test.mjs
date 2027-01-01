import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sentencesOf } from "../src/lib/sentences.ts";

const content = async (file) => JSON.parse(await readFile(new URL(`../content/${file}`, import.meta.url), "utf8"));
const books = await Promise.all((await content("catalog.json")).map(({ slug }) => content(`books/${slug}.json`)));
const texts = books.flatMap(({ chapters }) =>
  chapters.flatMap(({ articles }) => articles.flatMap(({ blocks }) => blocks.flatMap((block) => ("c" in block ? [block.c] : [])))),
);

const split = (text) => sentencesOf(text).map(({ start, end }) => text.slice(start, end));

test("문장마다 나누고, 사이의 빈칸은 앞 문장에 둔다", () => {
  assert.deepEqual(split("하나님은 사랑이시다. 왜 그럴까요? 보라!"), ["하나님은 사랑이시다. ", "왜 그럴까요? ", "보라!"]);
  assert.deepEqual(split("끝맺지 않은 줄"), ["끝맺지 않은 줄"]);
  assert.deepEqual(split(""), [""]);
});

test("닫는 따옴표와 괄호는 앞 문장에 붙인다", () => {
  assert.deepEqual(split("“가라.” 그가 말했다. (요 3:16) 우리도 간다."), ["“가라.” ", "그가 말했다. (요 3:16) 우리도 간다."]);
});

test("번호, 문답 표시, 말줄임표에서는 나누지 않는다", () => {
  for (const text of ["Q. 성령은 누구신가?", "Q1. 성령은 누구신가?", "1. 첫째 이유", "2008. 3. 1 주일", "그는 ... 말이 없었다"]) {
    assert.deepEqual(split(text), [text]);
  }
  assert.deepEqual(split("왜 그럴까? 1. 사랑 때문이다. 2. 은혜 때문이다."), ["왜 그럴까? ", "1. 사랑 때문이다. ", "2. 은혜 때문이다."]);
});

test("모든 책에서 나눈 문장을 이으면 원문과 같다", () => {
  for (const text of texts) {
    const sentences = sentencesOf(text);
    assert.equal(sentences.map(({ start, end }) => text.slice(start, end)).join(""), text);
    if (text.trim()) for (const { start, end } of sentences) assert.ok(text.slice(start, end).trim(), text);
  }
});
