import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { describeVerdict, insetVerdict, pageDrawn, screenProblems } from "./ios-insets.mjs";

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

// 아래 기록은 2026-12-25에 GitHub의 맥에서 앱이 실제로 남긴 줄이다.
// 인텔 맥은 가끔 아주 느려서, 화면이 다 뜨기 전에 물은 때가 있었다. 그때는 화면이 밀린 것이 아니라 아직 그려지지 않은 것이다.
const real = (...lines) => lines.map((line) => `2026-12-25 11:46:42.027 App[17301:56012] ${line}`).join("\n");
const COVER = '"viewport":"width=device-width, initial-scale=1, viewport-fit=cover"';

test("화면을 불러오는 중에 물었으면 밀림이 아니라 모름이다", () => {
  const verdict = insetVerdict(
    real(
      "INSETS at-probe win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=30 url=/books/prayer item=/books/prayer",
      `INSETS probe {"used":"0px 0px","env":"0px 0px 0px 0px","shown":"0px",${COVER},"path":"/books/prayer","ready":"loading","size":"402x874","scrollY":0,"origin":1798199194977,"now":1798199209011,"nav":"0/0/0/0","paint":""}`,
    ),
  );
  assert.equal(verdict.status, "unknown");
  assert.equal(verdict.reason, "loading");
  assert.match(describeVerdict(verdict), /^모름 \(화면을 아직 불러오는 중/);
});

test("화면 프로세스가 죽어 다시 불러오는 중에 물었어도 모름이다", () => {
  const verdict = insetVerdict(
    real(
      "INSETS kill _killWebContentProcess",
      "INSETS at-probe win=62/34 web=62/34 page=62/34 contain=0 loading=1 progress=30 url=/books/prayer/223429431843 item=/books/prayer/223429431843",
      `INSETS probe {"used":"0px 0px","env":"0px 0px 0px 0px","shown":null,${COVER},"path":"/books/prayer/223429431843","ready":"loading","size":"402x874","scrollY":0,"origin":1798200321012,"now":1798200321136,"nav":"0/0/0/0","paint":""}`,
    ),
  );
  assert.equal(verdict.status, "unknown");
  assert.equal(verdict.reason, "loading");
});

test("화면이 들어오기 전의 빈 문서에 물었으면 모름이다", () => {
  const verdict = insetVerdict(
    real(
      "INSETS at-probe win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=10 url=/settings item=-",
      'INSETS probe {"used":"0px 0px","env":"0px 0px 0px 0px","shown":null,"path":"blank","ready":"complete","scrollY":0,"origin":1798199403760,"now":1798199403859,"nav":null,"paint":""}',
    ),
  );
  assert.equal(verdict.status, "unknown");
  assert.equal(verdict.reason, "blank");
  assert.match(describeVerdict(verdict), /^모름 \(아직 빈 화면/);
});

test("다 불러왔어도 앱이 화면의 첫 그림을 받기 전이면 모름이다", () => {
  // 화면 쪽은 다 불러왔다고 하지만(ready complete), 앱은 아직 이 화면이 여백까지 쓰는 화면인지 모른다(contain=1).
  // 그때 아이폰 화면에는 아무것도 그려져 있지 않았다.
  const verdict = insetVerdict(
    real(
      "INSETS at-probe win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=100 url=/books/prayer item=/books/prayer",
      `INSETS probe {"used":"0px 0px","env":"0px 0px 0px 0px","shown":"0px",${COVER},"path":"/books/prayer","ready":"complete","size":"402x874","scrollY":0,"origin":1798199194980,"now":1798199214686,"nav":"0/16998/16998/17148","paint":"first-contentful-paint=16978"}`,
    ),
  );
  assert.equal(verdict.status, "unknown");
  assert.equal(verdict.reason, "undrawn");
  assert.match(describeVerdict(verdict), /^모름 \(화면이 아직 그려지지 않음/);
});

test("앱은 여백을 아는데 다 그려진 화면이 0을 쓰면 밀림이다", () => {
  // 예전 시험 방법으로 열어 실제로 밀렸을 때의 기록(iOS 27.2).
  const verdict = insetVerdict(
    real(
      "INSETS at-probe win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/records item=/records",
      `INSETS probe {"used":"0px 0px","env":"0px 0px 0px 0px","shown":"0px",${COVER},"path":"/records","ready":"complete","size":"402x874","scrollY":0,"origin":1798193186417,"now":1798193193289,"nav":"0/79/79/121","paint":"first-contentful-paint=232"}`,
    ),
  );
  assert.equal(verdict.status, "shifted");
  assert.match(describeVerdict(verdict), /^밀림 /);
});

test("다 그려진 뒤에 물은 답은 맞음이다", () => {
  const verdict = insetVerdict(
    real(
      "INSETS at-probe win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/books/prayer/223429431843 item=/books/prayer/223429431843",
      `INSETS probe {"used":"62px 34px","env":"62px 0px 34px 0px","shown":"62px",${COVER},"path":"/books/prayer/223429431843","ready":"complete","size":"402x874","scrollY":0,"origin":1798200321012,"now":1798200362714,"nav":"0/154/154/371","paint":"first-contentful-paint=852"}`,
    ),
  );
  assert.equal(verdict.status, "ok");
});

test("앱이 답하지 않은 모름은 까닭을 그렇게 적는다", () => {
  const verdict = insetVerdict("");
  assert.equal(verdict.reason, "silent");
  assert.equal(describeVerdict(verdict), "모름 (앱이 여백을 답하지 않음)");
});

// 시험 스크립트(ios-screens.sh)가 화면마다 한 줄씩 적어 둔 판정. 이름, 판정, 설명 순서다.
// 화면이 다 그려졌는지 가리기. 화면을 찍거나 여백을 묻기 전에, 앱이 적어 가는 상태 줄을 보며 기다릴 때 쓴다.
// 인텔 맥에서 책 화면이 뜨는 데 36초가 걸린 때의 줄이다. 마지막 줄에서야 앱이 화면의 첫 그림을 받았다.
const SLOW_START = [
  "INSETS win=- web=0/0 page=0/0 contain=1 loading=0 progress=0 url=- item=-",
  "INSETS open /books/prayer",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=10 url=/books/prayer item=-",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=0 url=- item=-",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=10 url=/books/prayer item=-",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=30 url=/books/prayer item=/books/prayer",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=69 url=/books/prayer item=/books/prayer",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=100 url=/books/prayer item=/books/prayer",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/books/prayer item=/books/prayer",
];
// 첫 화면이 다 그려진 뒤에 화면 프로세스를 죽였을 때의 줄이다(iOS 27.2). 앱이 화면을 스스로 다시 불러온다.
const KILLED = [
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=100 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/ item=/",
  "INSETS kill _killWebContentProcess",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=1 progress=10 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=1 progress=30 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=1 progress=30 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=100 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/ item=/",
];
// 예전 방법으로 열었을 때의 줄이다(iOS 27.2). 첫 화면이 다 그려진 뒤에 찍을 화면을 한 번 더 불러왔다.
const LOADED_TWICE = [
  "INSETS win=62/34 web=62/34 page=0/0 contain=1 loading=0 progress=100 url=/ item=/",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/ item=/",
  "INSETS load /records",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=1 progress=10 url=/records item=/",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=1 progress=48 url=/records item=/records",
  "INSETS win=62/34 web=62/34 page=62/34 contain=0 loading=0 progress=100 url=/records item=/records",
];
// 기록의 앞쪽 줄만 남긴다. 앱이 거기까지 적었을 때 스크립트가 읽는 것과 같다.
const upTo = (lines, count) => real(...lines.slice(0, count));

test("앱이 화면의 첫 그림을 받기 전에는 다 그려진 것이 아니다", () => {
  for (let count = 0; count < SLOW_START.length; count += 1) {
    assert.equal(pageDrawn(upTo(SLOW_START, count)), false, SLOW_START[count - 1] ?? "빈 기록");
  }
});

test("다 불러오고 앱이 화면의 첫 그림까지 받으면 다 그려진 것이다", () => {
  assert.equal(pageDrawn(real(...SLOW_START)), true);
});

test("화면 프로세스를 죽이라고 시킨 실행은 죽은 뒤 다시 다 그려져야 다 그려진 것이다", () => {
  for (let count = 0; count < KILLED.length; count += 1) {
    assert.equal(pageDrawn(upTo(KILLED, count), "kill"), false, KILLED[count - 1] ?? "빈 기록");
  }
  assert.equal(pageDrawn(real(...KILLED), "kill"), true);
});

test("예전 방법으로 연 실행은 두 번째로 불러온 화면이 다 그려져야 다 그려진 것이다", () => {
  for (let count = 0; count < LOADED_TWICE.length; count += 1) {
    assert.equal(pageDrawn(upTo(LOADED_TWICE, count), "again"), false, LOADED_TWICE[count - 1] ?? "빈 기록");
  }
  assert.equal(pageDrawn(real(...LOADED_TWICE), "again"), true);
});

test("시킨 일을 알려 주지 않으면 처음 그려진 화면을 다 그려진 것으로 본다", () => {
  // 그래서 스크립트는 앱에 시킨 일(-StartAction)을 함께 알려 주어야 한다.
  assert.equal(pageDrawn(upTo(LOADED_TWICE, 2)), true);
  assert.equal(pageDrawn(upTo(KILLED, 2)), true);
});

test("앱이 다른 화면을 불러오거나 프로세스를 죽인 바로 뒤에는 앞서 그려진 화면을 치지 않는다", () => {
  assert.equal(pageDrawn(upTo(LOADED_TWICE, 3)), false);
  assert.equal(pageDrawn(upTo(KILLED, 3)), false);
});

test("앱이 첫 그림을 받았는지 적지 못하는 iOS에서는 다 불러온 것으로 가린다", () => {
  // contain 값은 화면 엔진이 밖에 내놓지 않은 것이라, 읽을 수 없는 iOS에서는 앱이 적지 않는다. 그런 줄을 지어 본 것이다.
  assert.equal(pageDrawn(real("INSETS win=62/34 web=62/34 loading=1 progress=48 url=/records item=/records")), false);
  assert.equal(pageDrawn(real("INSETS win=62/34 web=62/34 loading=0 progress=100 url=/records item=/records")), true);
});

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

// 앱의 시험용 코드는 켜진 뒤 정해 둔 시간 동안만 묻는 말에 답한다(CapacitorView.swift). 그 뒤에 물으면 화면이 멀쩡해도
// 판정이 모름이 되어 검사가 잘못 실패한다. GitHub의 맥에서는 가상 아이폰이 몇 분씩 멈칫할 때가 있다
// (2026-12-25에 본 가장 늦은 물음은 앱이 켜진 지 199초 뒤). 그래서 스크립트가 기다려 주는 시간보다 20분은 더 답하게 둔다.
test("앱이 묻는 말에 답하는 시간은 스크립트가 화면을 기다려 주는 시간보다 20분 넘게 길다", () => {
  const app = readFileSync(new URL("../ios/App/App/CapacitorView.swift", import.meta.url), "utf8");
  const script = readFileSync(new URL("./ios-screens.sh", import.meta.url), "utf8");
  const answers = app.match(/insetWatchEnds = ProcessInfo\.processInfo\.systemUptime \+ (\d+)$/m)?.[1];
  const waits = script.match(/^READY_LIMIT=\$\{READY_LIMIT:-(\d+)\}$/m)?.[1];
  assert.ok(answers, "앱이 답하는 시간을 찾지 못했습니다. 찾는 방법을 고쳐야 합니다.");
  assert.ok(waits, "스크립트가 기다려 주는 시간을 찾지 못했습니다. 찾는 방법을 고쳐야 합니다.");
  assert.ok(
    Number(answers) >= Number(waits) + 1200,
    `앱은 켜진 뒤 ${answers}초 동안만 답하는데 스크립트는 ${waits}초까지 기다려 준 뒤에 묻습니다.`,
  );
});
