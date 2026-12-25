import assert from "node:assert/strict";
import test from "node:test";
import { insetVerdict, screenProblems } from "./ios-insets.mjs";

// 앱이 남기는 기록과 같은 모양. device는 아이폰이 알려 준 여백, used는 화면이 실제로 쓴 여백이다.
const log = ({ device = "62/34", used = "62px 34px", env = "62px 0px 34px 0px" } = {}) =>
  [
    "2026-12-25 07:49:02.043 App[6231:25240] DiskCookieStorage changing policy from 2 to 0",
    "2026-12-25 07:49:02.301 App[6231:25240] INSETS win=0/0 web=0/0 page=0/0 contain=1 loading=1 url=-",
    `2026-12-25 07:49:14.812 App[6231:25240] INSETS at-probe win=${device} web=${device} page=${device} contain=0 loading=0 url=/records`,
    `2026-12-25 07:49:14.840 App[6231:25240] INSETS probe ${JSON.stringify({ env, used, path: "/records" })}`,
  ].join("\n");

test("화면이 아이폰의 여백을 그대로 쓰면 맞음이다", () => {
  const verdict = insetVerdict(log());
  assert.equal(verdict.status, "ok");
  assert.deepEqual(verdict.device, { top: 62, bottom: 34 });
  assert.deepEqual(verdict.page, { top: 62, bottom: 34 });
});

test("아이폰에는 여백이 있는데 화면이 0을 쓰면 밀림이다", () => {
  const verdict = insetVerdict(log({ used: "0px 0px", env: "0px 0px 0px 0px" }));
  assert.equal(verdict.status, "shifted");
  assert.deepEqual(verdict.page, { top: 0, bottom: 0 });
});

test("위쪽만 0이어도 밀림이다", () => {
  assert.equal(insetVerdict(log({ used: "0px 34px" })).status, "shifted");
});

test("아래쪽만 0이어도 밀림이다", () => {
  assert.equal(insetVerdict(log({ used: "62px 0px" })).status, "shifted");
});

test("여백이 없는 아이폰에서는 화면이 0을 써도 맞음이다", () => {
  assert.equal(insetVerdict(log({ device: "0/0", used: "0px 0px" })).status, "ok");
});

test("소수점 아래만 다른 값은 같은 것으로 본다", () => {
  assert.equal(insetVerdict(log({ used: "61.6667px 34.3px" })).status, "ok");
});

test("앱이 답하지 않았으면 모름이다", () => {
  const silent = log()
    .split("\n")
    .filter((line) => !line.includes("INSETS probe"))
    .join("\n");
  assert.equal(insetVerdict(silent).status, "unknown");
  assert.equal(insetVerdict("").status, "unknown");
});

test("화면 쪽에서 값을 읽지 못했으면 모름이다", () => {
  const failed = log().replace(/INSETS probe .*/, "INSETS probe 실패: Error Domain=WKErrorDomain Code=4");
  assert.equal(insetVerdict(failed).status, "unknown");
});

test("아이폰의 여백이 기록에 없으면 모름이다", () => {
  const noDevice = log()
    .split("\n")
    .filter((line) => !line.includes("INSETS at-probe"))
    .join("\n");
  assert.equal(insetVerdict(noDevice).status, "unknown");
});

test("여러 번 물었으면 마지막 답으로 본다", () => {
  const twice = [log({ used: "0px 0px" }), log()].join("\n");
  assert.equal(insetVerdict(twice).status, "ok");
  const worse = [log(), log({ used: "0px 0px" })].join("\n");
  assert.equal(insetVerdict(worse).status, "shifted");
});

test("화면이 받은 원래 값(env)도 함께 돌려준다", () => {
  const verdict = insetVerdict(log({ used: "62px 34px", env: "0px 0px 0px 0px" }));
  assert.equal(verdict.status, "ok");
  assert.deepEqual(verdict.env, { top: 0, bottom: 0 });
});

// 시험 스크립트(ios-screens.sh)가 화면마다 한 줄씩 적어 둔 판정. 이름, 판정, 설명 순서다.
const screens = (...lines) => lines.join("\n") + "\n";
const good = "맞음 (여백 위 62, 아래 34)";
const pushed = "밀림 (아이폰의 여백은 위 62, 아래 34인데 화면은 위 0, 아래 0을 씀)";

test("찍은 화면이 모두 맞으면 문제를 찾지 않는다", () => {
  assert.deepEqual(screenProblems(screens(`01-shelf ok ${good}`, `02-book ok ${good}`)), []);
});

test("밀린 화면이 있으면 그 화면을 알린다", () => {
  const problems = screenProblems(screens(`01-shelf ok ${good}`, `02-book shifted ${pushed}`, `06-records ok ${good}`));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^02-book: 밀림/);
});

test("여백을 확인하지 못한 화면도 알린다", () => {
  const problems = screenProblems(screens(`01-shelf unknown 모름 (앱이 여백을 답하지 않음)`, `02-book ok ${good}`));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^01-shelf: 모름/);
});

test("밀린 화면이 여럿이면 모두 알린다", () => {
  const problems = screenProblems(screens(`02-book shifted ${pushed}`, `08-missing shifted ${pushed}`));
  assert.deepEqual(
    problems.map((problem) => problem.split(":")[0]),
    ["02-book", "08-missing"],
  );
});

test("밀린 뒤에 더 알아본 줄은 화면으로 세지 않는다", () => {
  const problems = screenProblems(
    screens(`02-book shifted ${pushed}`, `02-book+5s shifted ${pushed}`, `02-book+forced ok ${good}`, `02-book+toggle unknown 모름`),
  );
  assert.equal(problems.length, 1);
});

test("되풀이해 열어 보는 실험의 줄은 화면으로 세지 않는다", () => {
  const text = screens(`01-shelf ok ${good}`, `load-0.5-r1 shifted ${pushed}`, `kill-r1-1 unknown 모름`, `quiet-r2-3 shifted ${pushed}`);
  assert.deepEqual(screenProblems(text), []);
});

test("확인한 화면이 하나도 없으면 알린다", () => {
  for (const text of ["", "\n", screens(`load-0.5-r1 ok ${good}`)]) {
    const problems = screenProblems(text);
    assert.equal(problems.length, 1, JSON.stringify(text));
    assert.match(problems[0], /확인한 화면이 없습니다/);
  }
});
