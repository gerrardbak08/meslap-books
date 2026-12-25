// 가상 아이폰에서 연 앱이 남긴 기록을 읽어, 화면이 시계와 홈 막대를 피하는 여백(안전 영역)을 제대로 썼는지 가린다.
// 여백을 쓰지 못하면 화면 맨 위가 시계 밑으로, 아래 메뉴가 홈 막대 위로 밀려 들어간다.
// 쓰는 법: node scripts/ios-insets.mjs <앱 기록 파일>                         앱 하나의 기록을 가린다
//         node scripts/ios-insets.mjs --check <판정 파일>                 찍어 둔 화면에 밀린 것이 있으면 실패한다
//         node scripts/ios-insets.mjs --drawn <앱 기록 파일> [again|kill]  화면이 다 그려졌으면 성공으로 끝난다
// 기록은 시험용 앱이 남긴다(ios/App/App/CapacitorView.swift의 "INSETS" 줄).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** 표시가 든 마지막 줄에서, 표시 뒤쪽을 준다. */
const lastAfter = (log, mark) => {
  const line = log
    .split("\n")
    .filter((each) => each.includes(mark))
    .at(-1);
  return line === undefined ? undefined : line.slice(line.indexOf(mark) + mark.length).trim();
};

/** "62px 34px"처럼 적힌 값에서 위와 아래를 읽는다. 읽지 못하면 null. */
const topBottom = (text, bottomAt) => {
  if (typeof text !== "string") return null;
  const values = text.trim().split(/\s+/).map((each) => Math.round(Number.parseFloat(each)));
  const top = values[0];
  const bottom = values[bottomAt];
  return Number.isFinite(top) && Number.isFinite(bottom) ? { top, bottom } : null;
};

const unknown = (reason, values = {}) => ({ status: "unknown", reason, device: null, page: null, env: null, ...values });

/**
 * 앱 기록 하나를 읽어 가린다.
 * status: "ok"(맞음), "shifted"(다 그려진 화면이 아이폰의 여백만큼 쓰지 않음), "unknown"(가릴 수 없음)
 * reason: 모름일 때 그 까닭. "silent"(앱이 답하지 않음), "blank"(화면이 들어오기 전의 빈 문서에 물음),
 *         "loading"(화면을 불러오는 중에 물음), "undrawn"(앱이 화면의 첫 그림을 받기 전에 물음)
 * device: 아이폰이 알려 준 여백. page: 화면이 실제로 쓴 여백. env: 화면이 화면 엔진에서 받은 값.
 */
export function insetVerdict(log) {
  const state = lastAfter(log, "INSETS at-probe ");
  const answer = lastAfter(log, "INSETS probe ");
  const win = state?.match(/\bwin=(\d+)\/(\d+)/);
  if (!win || answer === undefined) return unknown("silent");
  let reply;
  try {
    reply = JSON.parse(answer);
  } catch {
    return unknown("silent");
  }
  const device = { top: Number(win[1]), bottom: Number(win[2]) };
  const page = topBottom(reply?.used, 1);
  if (!page) return unknown("silent");
  const values = { device, page, env: topBottom(reply.env, 2) };
  // 소수점 아래만 다른 값은 같은 것으로 본다.
  const same = Math.abs(page.top - device.top) <= 1 && Math.abs(page.bottom - device.bottom) <= 1;
  if (same) return { status: "ok", ...values };
  // 화면이 다 그려지기 전에는 여백이 아직 0이다. 그때 물은 것은 밀린 것이 아니라 덜 뜬 것이다.
  // 느린 맥에서는 앱이 뜨는 데 20초가 넘게 걸릴 때가 있어, 이 셋을 밀림과 가려 둔다.
  if (reply.path === "blank") return unknown("blank", values);
  if (typeof reply.ready === "string" && reply.ready !== "complete") return unknown("loading", values);
  // contain=1은 앱이 이 화면의 첫 그림을 아직 받지 못했다는 뜻이다. 받으면 여백까지 쓰는 화면임을 알고 0으로 바뀐다.
  if (/\bcontain=1\b/.test(state)) return unknown("undrawn", values);
  return { status: "shifted", ...values };
}

const pair = (insets) => `위 ${insets.top}, 아래 ${insets.bottom}`;

const WHY_UNKNOWN = {
  silent: "앱이 여백을 답하지 않음",
  blank: "아직 빈 화면임. 화면이 들어오기 전에 물음",
  loading: "화면을 아직 불러오는 중에 물음",
  undrawn: "화면이 아직 그려지지 않음. 앱이 화면의 첫 그림을 받기 전에 물음",
};

/** 판정을 한 줄로 적는다. */
export function describeVerdict({ status, reason, device, page, env }) {
  if (status === "unknown") return `모름 (${WHY_UNKNOWN[reason] ?? WHY_UNKNOWN.silent})`;
  const engine = env ? `, 화면 엔진이 준 값은 ${pair(env)}` : "";
  if (status === "ok") return `맞음 (여백 ${pair(page)}${engine})`;
  return `밀림 (아이폰의 여백은 ${pair(device)}인데 화면은 ${pair(page)}을 씀${engine})`;
}

/** 앱에 시킨 일(-StartAction)마다, 앱이 그 일을 할 때 기록에 남기는 줄. */
const ACTION_LINE = { again: "INSETS load ", kill: "INSETS kill " };

/**
 * 앱 기록으로 보아 화면이 다 그려졌는지 가린다. 화면을 찍거나 여백을 묻기 전에 이것으로 기다린다.
 * 앱은 상태가 바뀔 때마다 "INSETS win=" 줄을 적는다(-InsetLog 1). 마지막 상태가 "다 불러왔고(loading=0 progress=100)
 * 화면의 첫 그림도 받았다(contain=1이 아님)"이면 다 그려진 것이다.
 * 앱이 다른 화면을 불러오거나 화면 프로세스를 죽이면, 그 뒤에 적은 상태만 본다.
 * startAction: 앱에 시킨 일. "again"(조금 뒤에 화면을 한 번 더 불러옴)이나 "kill"(화면 프로세스를 죽임)을 시켰으면,
 *              앱이 그 일을 하기 전에는 다 그려진 것으로 치지 않는다.
 */
export function pageDrawn(log, startAction = "") {
  const asked = ACTION_LINE[startAction];
  let acted = asked === undefined;
  let drawn = false;
  for (const line of log.split("\n")) {
    if (Object.values(ACTION_LINE).some((mark) => line.includes(mark))) {
      drawn = false;
      if (asked !== undefined && line.includes(asked)) acted = true;
    } else if (line.includes("INSETS win=")) {
      drawn = /\bloading=0 progress=100\b/.test(line) && !/\bcontain=1\b/.test(line);
    }
  }
  return acted && drawn;
}

/**
 * 시험 스크립트(ios-screens.sh)가 한 줄씩 적어 둔 판정(이름, 판정, 설명)에서 찍어 둔 화면의 줄만 고른다.
 * 찍어 두는 화면은 이름이 두 자리 숫자로 시작한다. 밀린 뒤에 더 알아본 줄(이름+무엇)과 되풀이 실험의 줄은 화면이 아니다.
 */
const screenLines = (text) =>
  text
    .split("\n")
    .map((line) => line.match(/^(\d\d-[^\s+]+) (\S+) ?(.*)$/))
    .filter(Boolean)
    .map(([, name, status, told]) => ({ name, status, told }));

/** 찍어 둔 화면 가운데 쓸 수 없는 것을 글로 돌려준다. 없으면 빈 목록이다. */
export function screenProblems(text) {
  const screens = screenLines(text);
  if (screens.length === 0) return ["여백을 확인한 화면이 없습니다."];
  return screens.filter(({ status }) => status !== "ok").map(({ name, status, told }) => `${name}: ${told || status}`);
}

const read = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    // 파일이 없으면 가릴 값이 없는 것이다.
    return "";
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [first, second, third] = process.argv.slice(2);
  if (first === "--drawn" && second) {
    // 스크립트가 기다리면서 되풀이해 묻는다. 답은 끝나는 값으로만 준다.
    process.exitCode = pageDrawn(read(second), third) ? 0 : 1;
  } else if (first === "--check" && second) {
    // 찍어 둔 화면이 모두 여백을 제대로 썼는지 본다.
    const text = read(second);
    const problems = screenProblems(text);
    if (problems.length === 0) {
      console.log(`찍어 둔 화면 ${screenLines(text).length}장이 모두 여백을 제대로 썼습니다.`);
    } else {
      console.log("여백을 쓰지 못했거나 확인하지 못한 화면이 있습니다. 밀린 화면은 맨 위가 시계 밑으로 들어가 있어 쓸 수 없습니다.");
      for (const problem of problems) console.log(`- ${problem}`);
      process.exitCode = 1;
    }
  } else if (first && !first.startsWith("--")) {
    const verdict = insetVerdict(read(first));
    // 첫 낱말은 스크립트가 읽는 판정이다.
    console.log(`${verdict.status} ${describeVerdict(verdict)}`);
  } else {
    console.error("쓰는 법: node scripts/ios-insets.mjs <앱 기록 파일>");
    console.error("        node scripts/ios-insets.mjs --check <화면마다 판정을 적은 파일>");
    console.error("        node scripts/ios-insets.mjs --drawn <앱 기록 파일> [again|kill]");
    process.exit(2);
  }
}
