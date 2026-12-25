import assert from "node:assert/strict";
import test from "node:test";
import { systemLookFor } from "../src/lib/system-look.ts";

test("어두운 화면을 고르면 아이폰도 어두운 모양으로 맞춘다", () => {
  assert.equal(systemLookFor("dark"), "DARK");
});

test("밝은 화면과 종이 화면은 밝은 모양으로 맞춘다", () => {
  assert.equal(systemLookFor("light"), "LIGHT");
  assert.equal(systemLookFor("paper"), "LIGHT");
});

test("기기 설정을 따르기로 했거나 아직 모르면 아이폰에 맡긴다", () => {
  assert.equal(systemLookFor("system"), "DEFAULT");
  assert.equal(systemLookFor(undefined), "DEFAULT");
});
