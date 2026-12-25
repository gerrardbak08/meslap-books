import assert from "node:assert/strict";
import test from "node:test";
import { policyFor } from "../src/lib/policy.ts";

const textOf = (section) => section.lines.join(" ");

test("개인정보 안내가 맨 앞에 있다", () => {
  for (const inApp of [true, false]) assert.equal(policyFor(inApp)[0].id, "privacy");
});

test("앱의 개인정보 안내는 기록이 아이폰에만 있고 앱을 지우면 지워진다고 알린다", () => {
  const privacy = textOf(policyFor(true)[0]);
  assert.match(privacy, /이 아이폰에만 저장/);
  assert.match(privacy, /앱을 지우면/);
  assert.doesNotMatch(privacy, /서버|브라우저/);
});

test("앱의 개인정보 안내는 아이폰 백업에 기록이 함께 들어갈 수 있다고 알린다", () => {
  assert.match(textOf(policyFor(true)[0]), /백업/);
  assert.doesNotMatch(textOf(policyFor(false)[0]), /백업/);
});

test("웹의 개인정보 안내는 검색어와 접속 기록이 서버에 전달된다고 알린다", () => {
  const privacy = textOf(policyFor(false)[0]);
  assert.match(privacy, /검색어/);
  assert.match(privacy, /접속 기록/);
  assert.doesNotMatch(privacy, /앱을 지우면/);
});

test("개인정보 안내 말고는 앱과 웹의 글이 같다", () => {
  assert.deepEqual(policyFor(true).slice(1), policyFor(false).slice(1));
});
