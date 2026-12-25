// 아이폰 앱을 Apple에 올릴 때 쓰는 도구. scripts/ios-upload.sh와 .github/workflows/ios-upload.yml이 부른다.
// 쓰는 법: node scripts/ios-upload.mjs <할 일> ... (할 일의 목록은 맨 아래 COMMANDS)
import { createPrivateKey, sign } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// 청할 수 있는 일 (.github/ios-upload.txt의 action).
export const ACTIONS = ["none", "rehearse", "sign", "upload"];
// 앱을 만들어야 하는 일.
const BUILDS = ["rehearse", "sign", "upload"];
// 우리말 토씨를 맞추려고 따로 적어 둔다.
const SUBJECT = { action: "action이", build: "build가" };

/** 청 파일의 글에서 할 일과 빌드 번호를 읽는다. 잘못 적힌 청은 까닭을 적은 오류로 알린다. */
export function parseRequest(text) {
  const found = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([a-z]+)=(.*)$/);
    if (!match) throw new Error(`읽을 수 없는 줄이 있습니다: ${line}`);
    const [, key, value] = match;
    if (!(key in SUBJECT)) throw new Error(`모르는 항목이 있습니다: ${key}`);
    if (key in found) throw new Error(`${SUBJECT[key]} 두 번 적혀 있습니다.`);
    found[key] = value.trim();
  }
  for (const key of Object.keys(SUBJECT)) {
    if (!(key in found)) throw new Error(`${SUBJECT[key]} 없습니다.`);
  }
  if (!ACTIONS.includes(found.action)) {
    throw new Error(`action은 ${ACTIONS.join(", ")} 가운데 하나여야 합니다: ${found.action}`);
  }
  if (!/^[1-9][0-9]{0,8}$/.test(found.build)) {
    throw new Error(`build는 1 이상의 숫자 하나여야 합니다: ${found.build}`);
  }
  return { action: found.action, build: found.build };
}

/**
 * 앱 식별자는 한 곳(capacitor.config.ts)에만 적어 둔다. 그 파일의 글에서 읽는다.
 * 타입스크립트를 읽지 못하는 Node에서도 이 도구가 돌 수 있게 불러오지 않고 글로 읽는다.
 */
export function readAppId(text) {
  const found = [...text.matchAll(/^\s*appId:\s*["']([^"']+)["']/gm)];
  if (found.length !== 1) throw new Error("capacitor.config.ts에서 앱 식별자(appId)를 찾지 못했습니다.");
  return found[0][1];
}

const TEAM = /^[A-Z0-9]{10}$/;

/**
 * 만들어 둔 앱을 서명해 내보낼 때 Xcode에 주는 설정.
 * 서명은 Apple이 맡아 두는 배포용 인증서로 자동으로 받고(automatic), TestFlight 내부 시험용으로만 쓴다.
 * 올리라고 했을 때만 Apple로 보내고, 그 밖에는 파일로만 내보낸다.
 */
export function exportSettings({ action, teamId }) {
  if (!BUILDS.includes(action)) throw new Error(`설정은 ${BUILDS.join(", ")}에만 만듭니다: ${action}`);
  if (!TEAM.test(teamId ?? "")) throw new Error("팀 번호는 대문자와 숫자 열 글자여야 합니다.");
  return {
    destination: action === "upload" ? "upload" : "export",
    // 빌드 번호는 청에 적은 것을 그대로 쓴다. Xcode가 알아서 올리지 않게 한다.
    manageAppVersionAndBuildNumber: false,
    method: "app-store-connect",
    signingStyle: "automatic",
    teamID: teamId,
    testFlightInternalTestingOnly: true,
  };
}

const xml = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** 설정을 Xcode가 읽는 파일 모양(plist)으로 적는다. 값은 글과 참·거짓만 쓴다. */
export function plist(settings) {
  const rows = Object.entries(settings).map(([key, value]) => {
    const body = typeof value === "boolean" ? `<${value}/>` : `<string>${xml(value)}</string>`;
    return `\t<key>${key}</key>\n\t${body}\n`;
  });
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    `<plist version="1.0">\n<dict>\n${rows.join("")}</dict>\n</plist>\n`
  );
}

/**
 * 설정에 쓴 항목을 이 맥의 Xcode가 아는지 본다. help는 `xcodebuild -help`가 내놓은 글이다.
 * Xcode는 모르는 항목을 말없이 흘려버리므로, 내부 시험용으로만 올린다고 적은 것이 통하지 않을 수 있다.
 */
export function helpProblems(help, settings) {
  const start = help.search(/keys for -exportOptionsPlist/i);
  if (start < 0) return ["Xcode의 도움말에서 설정 항목의 목록을 찾지 못했습니다. 쓰는 항목을 이 Xcode가 아는지 확인하지 못했습니다."];
  const list = help.slice(start);
  return Object.keys(settings)
    .filter((key) => !new RegExp(`^[ \\t]*${key}[ \\t]*:`, "m").test(list))
    .map((key) => `이 Xcode는 설정 항목 ${key}을(를) 모릅니다.`);
}

/**
 * GitHub에 붙여 넣은 Apple 키(.p8 파일의 내용)를 Xcode가 읽는 파일 모양으로 고쳐 준다.
 * 붙여 넣다가 줄바꿈이 빈칸이나 \n 글자로 바뀌어도, 머리말이 빠져도 받는다. 키 자체는 바꾸지 않는다.
 * 오류에는 넣은 내용을 싣지 않는다.
 */
export function normalizeKey(text) {
  const wrong = () =>
    new Error(
      "GitHub에 넣은 ASC_KEY_P8이 Apple에서 내려받은 키 파일(.p8)의 내용이 아닙니다. 파일을 열어 처음부터 끝까지 그대로 다시 붙여 넣어야 합니다.",
    );
  const body = String(text ?? "")
    .replaceAll("\\n", "\n")
    .replace(/-----[A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw wrong();
  let key;
  try {
    key = createPrivateKey({ key: Buffer.from(body, "base64"), format: "der", type: "pkcs8" });
  } catch {
    throw wrong();
  }
  // Apple의 키는 P-256 곡선의 키다.
  if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw wrong();
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END PRIVATE KEY-----\n`;
}

const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Apple에 물을 때 보이는 이름표(토큰)를 만든다. 모양은 Apple의 "Generating Tokens for API Requests"를 따른다.
 * Apple은 끝나는 때가 20분보다 먼 이름표를 받지 않아 10분만 쓴다.
 */
export function apiToken({ keyId, issuerId, key, now = Date.now() }) {
  const issued = Math.floor(now / 1000);
  const head = part({ alg: "ES256", kid: keyId, typ: "JWT" });
  const claims = part({ iss: issuerId, iat: issued, exp: issued + 600, aud: "appstoreconnect-v1" });
  const signature = sign("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  return `${head}.${claims}.${signature.toString("base64url")}`;
}

const APPLE = "https://api.appstoreconnect.apple.com";

/**
 * Apple(App Store Connect)에 묻는 함수를 만든다. 물으면 { status, body }를 돌려준다.
 * 답이 JSON이 아니면 body는 null이다. 거절당한 것은 오류로 던지지 않고 상태로 알린다.
 */
export function makeApi({ token, fetch = globalThis.fetch, base = APPLE }) {
  return async (method, path, body) => {
    const headers = { authorization: `Bearer ${token}`, accept: "application/json" };
    const options = { method, headers };
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch(`${base}${path}`, options);
    let content = null;
    try {
      content = JSON.parse(await response.text());
    } catch {
      // JSON이 아닌 답은 내용 없이 상태만 돌려준다.
    }
    return { status: response.status, body: content };
  };
}

const refused = (status) => {
  if (status === 401) {
    return "Apple이 키를 받아 주지 않았습니다(401). GitHub에 넣은 ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 세 값이 같은 키의 것인지 확인해야 합니다.";
  }
  if (status === 403) {
    return "Apple이 이 키로는 할 수 없는 일이라고 답했습니다(403). 키의 권한이 낮거나, Apple 개발자 사이트에 동의하지 않은 새 약관이 있을 때 이렇게 답합니다.";
  }
  return `Apple이 뜻밖의 답을 했습니다(${status}).`;
};

/**
 * 앱을 만들기 전에 Apple에 물어 둘 것을 묻는다: 키가 통하는지, 앱 식별자가 등록되어 있는지, App Store Connect에 앱이 있는지.
 * 서명을 받아 볼 때(sign)만 앱 식별자를 등록한다. 올릴 때(upload)는 식별자와 앱이 모두 있어야 나아간다.
 * 돌려주는 lines는 누구나 보는 실행 기록에 찍으므로 팀 번호나 Apple이 보낸 글을 넣지 않는다.
 * teamId는 앱 식별자에 붙어 오는 번호(seedId)다. 새로 만든 개발자 계정에서는 팀 번호와 같다.
 */
export async function preflight({ api, action, appId, name }) {
  const lines = [];
  const stop = (line) => {
    lines.push(line);
    return { ok: false, lines };
  };

  // 이름이 비슷한 식별자도 함께 올 수 있어, 글자가 똑같은 것만 고른다.
  const listed = await api("GET", `/v1/bundleIds?filter[identifier]=${appId}&limit=200`);
  if (listed.status !== 200 || !Array.isArray(listed.body?.data)) return stop(refused(listed.status));
  lines.push("Apple이 키를 받아 주었습니다.");
  let found = listed.body.data.find((item) => item.attributes?.identifier === appId);
  if (found) {
    lines.push(`앱 식별자 ${appId}는 Apple에 등록되어 있습니다.`);
  } else if (action !== "sign") {
    return stop(`앱 식별자 ${appId}가 Apple에 등록되어 있지 않습니다. 서명 받아 보기(sign)를 먼저 해야 합니다.`);
  } else {
    const made = await api("POST", "/v1/bundleIds", {
      data: { type: "bundleIds", attributes: { identifier: appId, name, platform: "IOS" } },
    });
    if (made.status === 409) {
      return stop(
        `Apple이 앱 식별자 ${appId}의 등록을 받아 주지 않았습니다(409). 보낸 내용이 틀렸거나 다른 개발자가 먼저 등록한 식별자일 때 이렇게 답합니다. Apple의 답은 비공개 기록에 있습니다.`,
      );
    }
    if (made.status !== 201 || !made.body?.data) return stop(refused(made.status));
    found = made.body.data;
    lines.push(`앱 식별자 ${appId}를 Apple에 등록했습니다.`);
  }
  const teamId = found.attributes?.seedId ?? "";
  if (!TEAM.test(teamId)) return stop("Apple의 답에서 팀 번호를 읽지 못했습니다.");

  const apps = await api("GET", `/v1/apps?filter[bundleId]=${appId}&limit=200`);
  if (apps.status !== 200 || !Array.isArray(apps.body?.data)) return stop(refused(apps.status));
  if (apps.body.data.some((item) => item.attributes?.bundleId === appId)) {
    lines.push("App Store Connect에 앱이 만들어져 있습니다.");
  } else {
    const missing = "App Store Connect에는 아직 앱이 없습니다. 올리기 전에 App Store Connect 웹사이트에서 앱을 만들어야 합니다.";
    if (action === "upload") return stop(missing);
    lines.push(missing);
  }
  return { ok: true, teamId, lines };
}

// 서명 이름은 "Apple Distribution: 이름 (팀 번호)" 꼴이다. 혼자 등록한 계정에서는 이 이름이 본인의 실명이다.
const IDENTITY = /((?:Apple|iPhone|iOS|Mac) (?:Distribution|Development|Developer): )(.+?)( \()([A-Z0-9]{10})(\))/g;
// Xcode가 내보낸 결과 요약(DistributionSummary.plist)에는 팀 이름이 따로 적힌다.
const TEAM_NAME = /<key>team<\/key>\s*<dict>(?:(?!<\/dict>)[\s\S])*?<key>name<\/key>\s*<string>([^<]+)<\/string>/g;

// Xcode가 팀을 이름으로 부르는 글: Team "이름" does not have permission..., teamName='이름', "이름" (팀 번호).
const TEAM_CALLED = [/\bTeam "([^"\n]+)"/g, /\bteamName\s*[=:]\s*['"]([^'"\n]+)['"]/g, /"([^"\n]+)" \([A-Z0-9]{10}\)/g];

/**
 * 기록에서 서명한 사람(팀)의 이름을 찾아낸다. 찾은 이름은 redact에 넘겨 다른 자리에 나온 것까지 가린다.
 * 이름이 여기 적은 꼴로 한 번도 나오지 않으면 찾지 못한다.
 */
export function privateNames(text) {
  const names = new Set();
  for (const match of text.matchAll(IDENTITY)) names.add(match[2]);
  for (const pattern of [TEAM_NAME, ...TEAM_CALLED]) {
    for (const match of text.matchAll(pattern)) names.add(match[1]);
  }
  // 따옴표 안에 팀 번호나 빈 값이 든 것은 이름이 아니다.
  return [...names].filter((name) => !TEAM.test(name) && name !== "(null)");
}

// 그림 파일 이름의 배율 표시("AppIcon60x60@2x.png")는 메일 주소처럼 생겼지만 메일 주소가 아니다.
// 이것까지 가리면 기록에서 어느 파일인지 알 수 없게 된다. 그림 파일로 끝나는 것만 빼고, 나머지는 메일 주소로 보고 가린다.
const IMAGE_SCALE = String.raw`\d+x\.(?:png|jpe?g|gif|pdf|heic|webp|svg)(?![A-Za-z0-9-]|\.[A-Za-z0-9])`;
const EMAIL = new RegExp(String.raw`[A-Za-z0-9._%+-]+@(?!${IMAGE_SCALE})[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+`, "g");

/**
 * Xcode와 Apple이 쓴 글에서 이름과 번호를 가린다. known은 미리 아는 값({ value, label })이다.
 * 그 밖에 서명 이름 자리의 이름과 팀 번호, 키 파일의 내용, 이름표, 메일 주소를 가린다.
 * 모르는 자리에 다른 모양으로 나온 이름까지는 가리지 못한다. 그래서 가린 사본도 공개되지 않는 곳에만 둔다.
 */
export function redact(text, known) {
  let out = text;
  // 긴 값부터 바꾼다. 짧은 값이 긴 값의 한 부분일 때 긴 값이 조각나지 않게 한다.
  for (const { value, label } of [...known].sort((a, b) => b.value.length - a.value.length)) {
    if (value) out = out.split(value).join(`<${label}>`);
  }
  return out
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, "<키>")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "<이름표>")
    .replace(IDENTITY, "$1<이름>$3<팀 번호>$5")
    .replace(EMAIL, "<메일>");
}

// 실패했을 때 Xcode와 Apple이 남기는 글과 그 뜻. 첫 줄은 Apple 개발자 포럼(698117)에서 확인한 글이고,
// 나머지는 널리 알려진 글이지만 우리 실행에서 본 것은 아니다. 글귀는 Xcode 판마다 달라질 수 있다.
const REASONS = [
  [
    /Cloud signing permission error/i,
    () => "이 키로는 Apple이 서명을 대신 해 주지 않습니다. App Store Connect에서 키를 만들 때 권한(Access)을 Admin으로 골라야 합니다.",
  ],
  [
    /exportOptionsPlist error for key '(\w+)'/,
    (match) => `올릴 때 쓰는 설정의 ${match[1]} 값을 이 Xcode가 받지 않습니다. scripts/ios-upload.mjs의 exportSettings를 고쳐야 합니다.`,
  ],
  [
    /Redundant Binary Upload|must be higher than the previously uploaded version/i,
    () => "이 빌드 번호는 이미 올린 적이 있습니다. .github/ios-upload.txt의 build를 더 큰 숫자로 바꿔 다시 청해야 합니다.",
  ],
];

/** 실패한 기록에서 아는 까닭을 찾아 쉬운 말로 돌려준다. 모르는 까닭이면 빈 목록이다. */
export function explain(text) {
  const messages = [];
  for (const [pattern, say] of REASONS) {
    const match = text.match(pattern);
    if (match) messages.push(say(match));
  }
  return messages;
}

/**
 * 서명된 앱을 `codesign -dvv`로 본 글에서, Apple에 올릴 수 있는 서명인지 본다. 문제가 없으면 빈 목록이다.
 * 누구나 보는 실행 기록에 찍으므로 이름과 팀 번호는 넣지 않는다.
 */
export function signatureProblems(text, { appId, teamId }) {
  const value = (name) => text.match(new RegExp(`^${name}=(.*)$`, "m"))?.[1];
  const problems = [];
  // 맨 처음 나오는 Authority가 이 앱을 서명한 인증서다.
  const signer = value("Authority");
  if (!signer) {
    problems.push("서명이 임시 서명 그대로입니다. Apple의 서명을 받지 못했습니다.");
  } else if (!/^(Apple|iPhone) Distribution: /.test(signer)) {
    problems.push("배포용 인증서로 서명되지 않았습니다. 배포용이어야 Apple에 올릴 수 있습니다.");
  }
  if (value("Identifier") !== appId) problems.push(`서명된 앱의 앱 식별자가 ${appId}가 아닙니다.`);
  if (signer && value("TeamIdentifier") !== teamId) problems.push("서명한 팀이 Apple에 물어 알아낸 팀과 다릅니다.");
  return problems;
}

// Apple 개발자 사이트의 식별자 목록에 보이는 설명. 글자와 숫자, 빈칸만 쓸 수 있다.
const APP_ID_NAME = "MeslapBooks";

const appId = () => readAppId(readFileSync(new URL("../capacitor.config.ts", import.meta.url), "utf8"));

const COMMANDS = {
  // 청을 읽어 다음 단계에 넘긴다: request <청 파일>
  request([file]) {
    const { action, build } = parseRequest(readFileSync(file, "utf8"));
    console.log(action === "none" ? "청한 일이 없습니다." : `청한 일: ${action} (빌드 번호 ${build})`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `action=${action}\nbuild=${build}\n`);
  },

  // GitHub에 넣어 둔 키(ASC_KEY_P8)를 Xcode가 읽는 파일 내용으로 내놓는다: key > <키 파일>
  key() {
    process.stdout.write(normalizeKey(process.env.ASC_KEY_P8));
  },

  // 앱을 만들기 전에 Apple에 묻는다. 알릴 글은 화면에, 팀 번호는 TEAM_FILE에, 물은 것과 받은 답은 API_LOG에 적는다.
  async preflight() {
    const { ACTION, ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_FILE, ASC_API_BASE, TEAM_FILE, API_LOG } = process.env;
    const token = apiToken({ keyId: ASC_KEY_ID, issuerId: ASC_ISSUER_ID, key: readFileSync(ASC_KEY_FILE, "utf8") });
    const ask = makeApi({ token, base: ASC_API_BASE || APPLE });
    const api = async (method, path, body) => {
      const answer = await ask(method, path, body);
      // 거절당했을 때만 Apple이 보낸 글을 남긴다. 이 기록은 가린 사본으로만 밖에 나간다.
      const reason = answer.status >= 400 ? ` ${JSON.stringify(answer.body)}` : "";
      appendFileSync(API_LOG, `${method} ${path} → ${answer.status}${reason}\n`);
      return answer;
    };
    let result;
    try {
      result = await preflight({ api, action: ACTION, appId: appId(), name: APP_ID_NAME });
    } catch (error) {
      appendFileSync(API_LOG, `${error.stack}\n`);
      throw new Error("Apple에 닿지 못했습니다. 잠시 뒤에 다시 해 봐야 합니다.");
    }
    for (const line of result.lines) console.log(line);
    if (result.ok) writeFileSync(TEAM_FILE, result.teamId);
    else process.exitCode = 1;
  },

  // 내보낼 때 쓰는 설정 파일을 만들고, 이 Xcode가 아는 항목만 썼는지 본다: options <할 일> <팀 번호> <만들 파일> <xcodebuild -help의 글>
  options([action, teamId, file, help]) {
    const settings = exportSettings({ action, teamId });
    writeFileSync(file, plist(settings));
    const problems = helpProblems(readFileSync(help, "utf8"), settings);
    for (const problem of problems) console.log(problem);
    if (problems.length > 0) process.exitCode = 1;
  },

  // 실패한 기록에서 까닭을 찾아 쉬운 말로 알린다: explain <기록 파일>
  explain([file]) {
    const messages = explain(readFileSync(file, "utf8"));
    for (const message of messages) console.log(message);
    if (messages.length === 0) console.log("까닭을 바로 알 수 없습니다. Xcode가 남긴 글을 읽어 봐야 합니다.");
  },

  // 받은 서명이 올릴 수 있는 것인지 본다: signature <codesign -dvv의 글> <팀 번호>
  signature([file, teamId]) {
    const problems = signatureProblems(readFileSync(file, "utf8"), { appId: appId(), teamId });
    for (const problem of problems) console.log(problem);
    if (problems.length > 0) process.exitCode = 1;
    else console.log("받은 서명을 살펴보았습니다. 배포용 인증서로 서명되었고 앱 식별자와 팀이 맞습니다.");
  },

  // 기록 폴더의 글을, 이름과 번호를 가려 결과 폴더에 <이름>.txt로 옮긴다: redact <기록 폴더> <결과 폴더>
  redact([from, to]) {
    const { ASC_KEY_ID = "", ASC_ISSUER_ID = "", TEAM_FILE = "" } = process.env;
    const files = readdirSync(from).filter((file) => statSync(join(from, file)).isFile());
    const texts = files.map((file) => readFileSync(join(from, file), "utf8"));
    const known = [
      { value: ASC_KEY_ID, label: "키 번호" },
      { value: ASC_ISSUER_ID, label: "발급자 번호" },
      { value: existsSync(TEAM_FILE) ? readFileSync(TEAM_FILE, "utf8").trim() : "", label: "팀 번호" },
      // 한 기록에서 찾은 이름은 다른 기록에서도 가린다.
      ...texts.flatMap(privateNames).map((value) => ({ value, label: "이름" })),
    ];
    files.forEach((file, index) => writeFileSync(join(to, `${file}.txt`), redact(texts[index], known)));
  },
};

async function main() {
  const [name, ...rest] = process.argv.slice(2);
  if (!(name in COMMANDS)) throw new Error(`할 일을 적어 주세요: ${Object.keys(COMMANDS).join(", ")}`);
  await COMMANDS[name](rest);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
