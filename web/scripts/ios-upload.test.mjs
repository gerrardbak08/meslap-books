import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { generateKeyPairSync, verify } from "node:crypto";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import config from "../capacitor.config.ts";
import {
  apiToken,
  explain,
  exportSettings,
  helpProblems,
  makeApi,
  normalizeKey,
  parseRequest,
  plist,
  preflight,
  privateNames,
  readAppId,
  redact,
  signatureProblems,
} from "./ios-upload.mjs";

// ── 청 읽기 (.github/ios-upload.txt) ──────────────────────────────────────────────

test("청한 일과 빌드 번호를 읽는다", () => {
  assert.deepEqual(parseRequest("action=upload\nbuild=7\n"), { action: "upload", build: "7" });
  assert.deepEqual(parseRequest("build=12\naction=none"), { action: "none", build: "12" });
});

test("설명 줄(#)과 빈 줄, 줄 끝의 빈칸은 건너뛴다", () => {
  const text = "# 무엇을 할지 적는다\r\n\r\n  # 들여 쓴 설명\r\naction=rehearse  \r\nbuild=3\t\r\n\r\n";
  assert.deepEqual(parseRequest(text), { action: "rehearse", build: "3" });
});

test("모르는 일을 청하면 할 수 있는 일을 알려 준다", () => {
  for (const action of ["publish", "Upload", "", "upload now"]) {
    assert.throws(() => parseRequest(`action=${action}\nbuild=1\n`), /action.*none, rehearse, sign, upload/, action);
  }
});

test("action이나 build가 빠져 있으면 알린다", () => {
  assert.throws(() => parseRequest("build=1\n"), /action이 없습니다/);
  assert.throws(() => parseRequest("action=none\n"), /build가 없습니다/);
  assert.throws(() => parseRequest(""), /action이 없습니다/);
});

// Apple은 빌드 번호로 숫자와 점만 받는다. 여기서는 헷갈리지 않게 1부터 올라가는 숫자 하나만 쓴다.
test("빌드 번호가 1 이상의 숫자 하나가 아니면 알린다", () => {
  for (const build of ["0", "01", "1.2", "-1", "abc", "", "1 2", "１"]) {
    assert.throws(() => parseRequest(`action=upload\nbuild=${build}\n`), /build.*1 이상의 숫자/, JSON.stringify(build));
  }
});

test("모르는 항목이나 두 번 적힌 항목, 모양이 다른 줄이 있으면 알린다", () => {
  assert.throws(() => parseRequest("action=none\nbuild=1\nteam=ABCDE12345\n"), /모르는 항목.*team/);
  assert.throws(() => parseRequest("action=none\naction=upload\nbuild=1\n"), /action이 두 번/);
  assert.throws(() => parseRequest("action=none\nbuild=1\n올려 주세요\n"), /읽을 수 없는 줄.*올려 주세요/);
});

test("저장소에 둔 청은 읽을 수 있는 모양이다", () => {
  const request = parseRequest(readFileSync(new URL("../../.github/ios-upload.txt", import.meta.url), "utf8"));
  assert.match(request.action, /^(none|rehearse|sign|upload)$/);
});

// ── Xcode에 주는 설정 (ExportOptions.plist) ────────────────────────────────────────

test("서명만 받아 볼 때는 Apple로 보내지 않고 파일로 내보내게 한다", () => {
  assert.deepEqual(exportSettings({ action: "sign", teamId: "ABCDE12345" }), {
    destination: "export",
    manageAppVersionAndBuildNumber: false,
    method: "app-store-connect",
    signingStyle: "automatic",
    teamID: "ABCDE12345",
    testFlightInternalTestingOnly: true,
  });
});

test("올리라고 했을 때만 Apple로 보내게 한다", () => {
  assert.equal(exportSettings({ action: "upload", teamId: "ABCDE12345" }).destination, "upload");
  assert.equal(exportSettings({ action: "rehearse", teamId: "0000000000" }).destination, "export");
  // 보내는 곳 말고는 서명만 받아 볼 때와 같다. 받아 본 서명 그대로 올라가야 하기 때문이다.
  assert.deepEqual(
    { ...exportSettings({ action: "upload", teamId: "ABCDE12345" }), destination: "export" },
    exportSettings({ action: "sign", teamId: "ABCDE12345" }),
  );
});

test("팀 번호가 대문자와 숫자 열 글자가 아니면 설정을 만들지 않는다", () => {
  for (const teamId of ["", "ABCDE1234", "ABCDE123456", "abcde12345", "ABCDE1234<", undefined]) {
    assert.throws(() => exportSettings({ action: "sign", teamId }), /팀 번호/, String(teamId));
  }
});

test("할 일이 없거나 모르는 일에는 설정을 만들지 않는다", () => {
  for (const action of ["none", "publish", undefined]) {
    assert.throws(() => exportSettings({ action, teamId: "ABCDE12345" }), /rehearse, sign, upload/, String(action));
  }
});

test("설정 파일은 Xcode가 읽는 모양(plist)이고, 다시 읽으면 넣은 값이 그대로 나온다", () => {
  const settings = exportSettings({ action: "upload", teamId: "ABCDE12345" });
  const text = plist(settings);
  assert.ok(
    text.startsWith(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
        '<plist version="1.0">\n<dict>\n',
    ),
    text,
  );
  assert.ok(text.endsWith("</dict>\n</plist>\n"), text);
  const entries = [...text.matchAll(/\t<key>(\w+)<\/key>\n\t(?:<string>([^<]*)<\/string>|<(true|false)\/>)\n/g)];
  assert.deepEqual(Object.fromEntries(entries.map(([, key, string, flag]) => [key, flag ? flag === "true" : string])), settings);
  assert.equal(entries.length, Object.keys(settings).length);
});

// Xcode가 알아듣는 설정 항목은 판마다 달라진다. 맥에서 `xcodebuild -help`가 내놓는 목록이 기준이므로
// 올리기 전에 그 목록과 맞춰 본다. 아래는 그 목록의 모양만 흉내 낸 것이다.
// 2026-12-26 GitHub의 맥(Xcode 26.6)이 내놓은 `xcodebuild -help`의 글에서 우리가 쓰는 항목과 그 둘레만 그대로 옮겼다.
const HELP = [
  "Usage: xcodebuild [-project <projectname>] [[-target <targetname>]...|-alltargets] [-configuration <configurationname>] [<buildsetting>=<value>]... [<buildaction>]...",
  "       xcodebuild -exportArchive -archivePath <xcarchivepath> [-exportPath <destinationpath>] -exportOptionsPlist <plistpath>",
  "",
  "Options:",
  "    -exportOptionsPlist PATH                                 specifies a path to a plist file that configures archive exporting",
  "",
  "Available keys for -exportOptionsPlist:",
  "",
  "\tdestination : String",
  "",
  "\t\tDetermines whether the app is exported locally or uploaded to Apple. Options are export or upload. The available options vary based on the selected distribution method. Defaults to export.",
  "",
  "\tdistributionBundleIdentifier : String",
  "",
  "\t\tReformat archive to focus on eligible target bundle identifier. Defaults to top level bundle identifier.",
  "",
  "\tmanageAppVersionAndBuildNumber : Bool",
  "",
  "\t\tShould Xcode manage the app's build number when uploading to App Store Connect? Defaults to YES.",
  "",
  "\tmethod : String",
  "",
  "\t\tDescribes how Xcode should export the archive. Available options: app-store-connect, release-testing, enterprise, debugging, developer-id, mac-application, and validation. The list of options varies based on the type of archive. Defaults to debugging. Additional options include app-store (deprecated: use app-store-connect), ad-hoc (deprecated: use release-testing), and development (deprecated: use debugging).",
  "",
  "\tsigningStyle : String",
  "",
  "\t\tThe signing style to use when re-signing the app for distribution. Options are manual or automatic. Apps that were automatically signed when archived default to automatic. Apps that were manually signed when archived default to manual. If your archive is manually signed and you choose to automatically sign when distributing, then Xcode will create provisioning profiles and managed cloud signing certificates as necessary, but will not register devices, register app IDs, or modify app ID settings.",
  "",
  "\tteamID : String",
  "",
  "\t\tThe Developer team to use for this export. Defaults to the team used to build the archive.",
  "",
  "\ttestFlightInternalTestingOnly : Bool",
  "",
  "\t\tWhen enabled, this build cannot be distributed via external TestFlight or the App Store. This is recommended for pull requests, development branches, and other builds that are not suitable for external distribution.",
  "",
  "\tuploadSymbols : Bool",
  "",
  "\t\tFor App Store exports, should the package include symbols? Defaults to YES.",
  "",
].join("\n");

test("Xcode가 아는 항목만 썼으면 문제를 찾지 않는다", () => {
  assert.deepEqual(helpProblems(HELP, exportSettings({ action: "upload", teamId: "ABCDE12345" })), []);
});

test("Xcode가 모르는 항목을 쓰면 그 항목을 알린다", () => {
  const older = HELP.replace("\ttestFlightInternalTestingOnly : Bool", "\tsomethingElse : String");
  const problems = helpProblems(older, exportSettings({ action: "upload", teamId: "ABCDE12345" }));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /testFlightInternalTestingOnly/);
});

test("항목 이름이 다른 낱말 속에 들어 있는 것은 아는 것으로 치지 않는다", () => {
  const other = HELP.replace("\tmethod : String", "\tmethodology : String");
  assert.match(helpProblems(other, exportSettings({ action: "sign", teamId: "ABCDE12345" }))[0], /method/);
});

test("도움말에 설정 항목 목록이 없으면 확인하지 못했다고 알린다", () => {
  for (const help of ["", "Usage: xcodebuild ...\n"]) {
    const problems = helpProblems(help, exportSettings({ action: "sign", teamId: "ABCDE12345" }));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /목록을 찾지 못했습니다/);
  }
});

// ── Apple 키 (.p8) ────────────────────────────────────────────────────────────────

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const PEM = privateKey.export({ format: "pem", type: "pkcs8" });

test("내려받은 키 파일의 내용을 그대로 받는다", () => {
  assert.equal(normalizeKey(PEM), PEM);
});

test("붙여 넣다가 줄바꿈이 바뀌었거나 머리말이 빠진 키도 받는다", () => {
  const body = PEM.split("\n")
    .filter((line) => line && !line.startsWith("-----"))
    .join("");
  const pasted = {
    "윈도우 줄바꿈": PEM.replaceAll("\n", "\r\n"),
    "줄바꿈이 빈칸으로": PEM.trim().replaceAll("\n", " "),
    "줄바꿈이 글자 \\n으로": PEM.trim().replaceAll("\n", "\\n"),
    "머리말 없이 한 줄": body,
    "앞뒤에 빈 줄": `\n\n  ${PEM}\n\n`,
  };
  for (const [how, text] of Object.entries(pasted)) assert.equal(normalizeKey(text), PEM, how);
});

test("Apple 키가 아니면 알리되 넣은 내용은 드러내지 않는다", () => {
  const other = generateKeyPairSync("ed25519").privateKey.export({ format: "pem", type: "pkcs8" });
  const curve = generateKeyPairSync("ec", { namedCurve: "secp384r1" }).privateKey.export({ format: "pem", type: "pkcs8" });
  const broken = PEM.replace(/[A-Za-z0-9+/]{20}\n/, "\n");
  for (const text of ["", "   ", "비밀번호1234abcd", other, curve, broken, undefined]) {
    assert.throws(
      () => normalizeKey(text),
      (error) => {
        assert.match(error.message, /ASC_KEY_P8/);
        for (const line of String(text ?? "").split(/\s+/)) {
          if (line.length >= 8 && !line.startsWith("-----")) assert.ok(!error.message.includes(line), "넣은 내용이 드러났습니다");
        }
        return true;
      },
    );
  }
});

// ── Apple에 보이는 이름표 (토큰) ─────────────────────────────────────────────────────

test("이름표는 Apple이 정한 모양이고 키로 서명되어 있다", () => {
  const now = Date.UTC(2026, 11, 26, 3, 4, 5, 678);
  const token = apiToken({ keyId: "KEYID12345", issuerId: "11111111-2222-3333-4444-555555555555", key: PEM, now });
  const [head, claims, signature, ...rest] = token.split(".");
  assert.deepEqual(rest, []);
  const read = (part) => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  assert.deepEqual(read(head), { alg: "ES256", kid: "KEYID12345", typ: "JWT" });
  const seconds = Math.floor(now / 1000);
  assert.deepEqual(read(claims), {
    iss: "11111111-2222-3333-4444-555555555555",
    iat: seconds,
    exp: seconds + 600,
    aud: "appstoreconnect-v1",
  });
  const signed = Buffer.from(signature, "base64url");
  assert.equal(signed.length, 64);
  assert.ok(verify("sha256", Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, signed));
  assert.doesNotMatch(token, /[+/=]/);
});

// Apple은 끝나는 때가 20분보다 먼 이름표를 받지 않는다.
test("이름표는 20분 안에 끝난다", () => {
  const token = apiToken({ keyId: "KEYID12345", issuerId: "issuer", key: PEM });
  const { iat, exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  assert.ok(exp - iat > 0 && exp - iat <= 20 * 60);
  assert.ok(Math.abs(iat - Date.now() / 1000) < 5);
});

// ── 앱 식별자 ────────────────────────────────────────────────────────────────────

// 올리는 도구는 Node가 타입스크립트를 못 읽는 곳(GitHub의 첫 단계)에서도 돌아야 해서 설정 파일을 글로 읽는다.
test("앱 식별자는 설정 파일(capacitor.config.ts)에 적힌 것을 읽는다", () => {
  const text = readFileSync(new URL("../capacitor.config.ts", import.meta.url), "utf8");
  assert.equal(readAppId(text), config.appId);
  assert.equal(readAppId("const config = {\n  appId: 'com.example.one',\n};"), "com.example.one");
});

test("설정 파일에서 앱 식별자를 찾지 못하면 알린다", () => {
  for (const text of ["", "const config = { appName: 'x' };", 'appId: "com.a.b",\n  appId: "com.c.d",']) {
    assert.throws(() => readAppId(text), /앱 식별자/);
  }
});

// ── Apple에 묻기 (App Store Connect API) ──────────────────────────────────────────

test("Apple에 물을 때 이름표를 붙이고, 답의 상태와 내용을 돌려준다", async () => {
  const asked = [];
  const fetch = async (url, options) => {
    asked.push({ url, ...options });
    return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  const api = makeApi({ token: "이름표", fetch });
  assert.deepEqual(await api("GET", "/v1/apps?limit=1"), { status: 200, body: { data: [] } });
  assert.deepEqual(asked, [
    {
      url: "https://api.appstoreconnect.apple.com/v1/apps?limit=1",
      method: "GET",
      headers: { authorization: "Bearer 이름표", accept: "application/json" },
    },
  ]);
});

test("보낼 내용이 있으면 JSON으로 싣는다", async () => {
  const asked = [];
  const fetch = async (url, options) => {
    asked.push({ url, ...options });
    return new Response('{"data":{"id":"B1"}}', { status: 201 });
  };
  const api = makeApi({ token: "t", fetch, base: "http://127.0.0.1:9" });
  assert.deepEqual(await api("POST", "/v1/bundleIds", { data: { type: "bundleIds" } }), { status: 201, body: { data: { id: "B1" } } });
  assert.equal(asked[0].url, "http://127.0.0.1:9/v1/bundleIds");
  assert.equal(asked[0].method, "POST");
  assert.equal(asked[0].headers["content-type"], "application/json");
  assert.equal(asked[0].body, '{"data":{"type":"bundleIds"}}');
});

test("답이 JSON이 아니어도 상태는 돌려준다", async () => {
  const api = makeApi({ token: "t", fetch: async () => new Response("<html>잠시 뒤에</html>", { status: 503 }) });
  assert.deepEqual(await api("GET", "/v1/apps"), { status: 503, body: null });
});

// Apple의 답을 흉내 낸다. answers는 "GET 주소"마다 [상태, 내용]이다. 적어 두지 않은 것을 물으면 404로 답한다.
function fakeApple(answers) {
  const asked = [];
  const api = async (method, path, body) => {
    asked.push(body === undefined ? `${method} ${path}` : [`${method} ${path}`, body]);
    const [status, content] = answers[`${method} ${path}`] ?? [404, { errors: [{ status: "404", code: "NOT_FOUND" }] }];
    return { status, body: content };
  };
  return { api, asked };
}

const APP = { appId: config.appId, name: "MeslapBooks" };
const BUNDLES = `GET /v1/bundleIds?filter[identifier]=${config.appId}&limit=200`;
const REGISTER = "POST /v1/bundleIds";
const APPS = `GET /v1/apps?filter[bundleId]=${config.appId}&limit=200`;
const bundle = (identifier, seedId = "ABCDE12345") => ({
  type: "bundleIds",
  id: "B1",
  attributes: { name: "MeslapBooks", identifier, platform: "IOS", seedId },
});
const app = (bundleId) => ({ type: "apps", id: "A1", attributes: { bundleId, name: config.appName, sku: "books" } });
const DENIED = { errors: [{ status: "403", code: "FORBIDDEN_ERROR", title: "This request is forbidden for security reasons" }] };

test("서명 받아 보기: 앱 식별자가 등록되어 있으면 그 팀 번호를 쓰고 새로 등록하지 않는다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [200, { data: [] }] });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, true);
  assert.equal(result.teamId, "ABCDE12345");
  assert.deepEqual(apple.asked, [BUNDLES, APPS]);
  assert.match(result.lines.join("\n"), /등록되어 있습니다/);
});

test("서명 받아 보기: 앱 식별자가 없으면 아이폰용으로 등록하고, 돌아온 팀 번호를 쓴다", async () => {
  const apple = fakeApple({
    [BUNDLES]: [200, { data: [] }],
    [REGISTER]: [201, { data: bundle(config.appId, "ZYXWV98765") }],
    [APPS]: [200, { data: [] }],
  });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, true);
  assert.equal(result.teamId, "ZYXWV98765");
  assert.deepEqual(apple.asked, [
    BUNDLES,
    [REGISTER, { data: { type: "bundleIds", attributes: { identifier: config.appId, name: "MeslapBooks", platform: "IOS" } } }],
    APPS,
  ]);
  assert.match(result.lines.join("\n"), /등록했습니다/);
});

test("이름이 비슷한 다른 식별자는 같은 것으로 치지 않는다", async () => {
  const apple = fakeApple({
    [BUNDLES]: [200, { data: [bundle(`${config.appId}.widget`, "OTHER00000"), bundle(`x.${config.appId}`, "OTHER00000")] }],
    [REGISTER]: [201, { data: bundle(config.appId) }],
    [APPS]: [200, { data: [] }],
  });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.teamId, "ABCDE12345");
  assert.equal(apple.asked[1][0], REGISTER);
});

test("서명 받아 보기: App Store Connect에 앱이 아직 없어도 나아가되, 없다는 것을 알린다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [200, { data: [] }] });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, true);
  assert.match(result.lines.join("\n"), /아직 앱이 없습니다/);
});

test("올리기: 앱 식별자가 등록되어 있지 않으면 등록하지 않고 멈춘다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [] }] });
  const result = await preflight({ api: apple.api, action: "upload", ...APP });
  assert.equal(result.ok, false);
  assert.equal(result.teamId, undefined);
  assert.deepEqual(apple.asked, [BUNDLES]);
  assert.match(result.lines.join("\n"), /sign.*먼저/);
});

test("올리기: App Store Connect에 앱이 없으면 멈춘다", async () => {
  const apple = fakeApple({
    [BUNDLES]: [200, { data: [bundle(config.appId)] }],
    [APPS]: [200, { data: [app(`${config.appId}.other`)] }],
  });
  const result = await preflight({ api: apple.api, action: "upload", ...APP });
  assert.equal(result.ok, false);
  assert.match(result.lines.join("\n"), /아직 앱이 없습니다.*웹사이트/);
});

test("올리기: 앱 식별자와 앱이 모두 있으면 나아간다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [200, { data: [app(config.appId)] }] });
  const result = await preflight({ api: apple.api, action: "upload", ...APP });
  assert.deepEqual({ ok: result.ok, teamId: result.teamId }, { ok: true, teamId: "ABCDE12345" });
  assert.deepEqual(apple.asked, [BUNDLES, APPS]);
});

test("Apple이 키를 받아 주지 않으면(401) 무엇을 확인할지 알리고 멈춘다", async () => {
  const apple = fakeApple({ [BUNDLES]: [401, { errors: [{ status: "401", code: "NOT_AUTHORIZED" }] }] });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, false);
  assert.deepEqual(apple.asked, [BUNDLES]);
  assert.match(result.lines.join("\n"), /401.*ASC_KEY_ID.*ASC_ISSUER_ID.*ASC_KEY_P8/s);
});

test("이 키로는 안 된다고 하면(403) 까닭이 될 만한 것을 알리고 멈춘다", async () => {
  for (const answers of [
    { [BUNDLES]: [403, DENIED] },
    { [BUNDLES]: [200, { data: [] }], [REGISTER]: [403, DENIED] },
    { [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [403, DENIED] },
  ]) {
    const result = await preflight({ api: fakeApple(answers).api, action: "sign", ...APP });
    assert.equal(result.ok, false);
    assert.match(result.lines.join("\n"), /403.*권한.*약관/s);
  }
});

test("뜻밖의 답에는 상태만 알리고 멈춘다", async () => {
  for (const answers of [
    { [BUNDLES]: [500, null] },
    { [BUNDLES]: [200, {}] },
    { [BUNDLES]: [200, { data: [] }], [REGISTER]: [201, {}] },
    { [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [502, null] },
  ]) {
    const result = await preflight({ api: fakeApple(answers).api, action: "sign", ...APP });
    assert.equal(result.ok, false);
    assert.match(result.lines.at(-1), /뜻밖의 답/);
  }
});

// 앱 식별자는 모든 개발자를 통틀어 하나뿐이어야 한다. 남이 먼저 등록했으면 Apple이 등록을 받아 주지 않는다.
test("앱 식별자 등록을 받아 주지 않으면(409) 까닭이 될 만한 것을 알리되 Apple의 답은 옮기지 않는다", async () => {
  const apple = fakeApple({
    [BUNDLES]: [200, { data: [] }],
    [REGISTER]: [409, { errors: [{ status: "409", code: "ENTITY_ERROR", detail: "이름과 번호가 든 답" }] }],
  });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, false);
  assert.equal(result.teamId, undefined);
  assert.match(result.lines.at(-1), /409.*다른 개발자/);
  assert.doesNotMatch(result.lines.join("\n"), /이름과 번호가 든 답/);
});

test("팀 번호를 읽지 못하면 멈춘다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [bundle(config.appId, "")] }] });
  const result = await preflight({ api: apple.api, action: "sign", ...APP });
  assert.equal(result.ok, false);
  assert.match(result.lines.join("\n"), /팀 번호를 읽지 못했습니다/);
});

// 알리는 글은 누구나 보는 실행 기록에 찍힌다.
test("알리는 글에는 팀 번호를 넣지 않는다", async () => {
  const apple = fakeApple({ [BUNDLES]: [200, { data: [bundle(config.appId)] }], [APPS]: [200, { data: [app(config.appId)] }] });
  const result = await preflight({ api: apple.api, action: "upload", ...APP });
  assert.doesNotMatch(result.lines.join("\n"), /ABCDE12345/);
});

// ── 기록에서 이름과 번호 가리기 ─────────────────────────────────────────────────────
// 이 저장소와 GitHub의 실행 기록은 누구나 볼 수 있다. 혼자 등록한 개발자 계정에서는 팀 이름이 곧 본인의 실명이고,
// Xcode가 남기는 글에 그 이름이 서명 이름으로 들어간다. 그래서 Xcode와 Apple이 쓴 글은 가린 사본만 남긴다.

const KNOWN = [
  { value: "KEYID12345", label: "키 번호" },
  { value: "11111111-2222-3333-4444-555555555555", label: "발급자 번호" },
  { value: "ABCDE12345", label: "팀 번호" },
];
const EXPORT_LOG = [
  "Command line invocation:",
  "    /Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild -exportArchive -authenticationKeyPath /tmp/x/AuthKey_KEYID12345.p8 -authenticationKeyID KEYID12345 -authenticationKeyIssuerID 11111111-2222-3333-4444-555555555555",
  'Signing Identity:     "Apple Distribution: Hong Gildong (ABCDE12345)"',
  "Authority=Apple Distribution: Hong Gildong (ABCDE12345)",
  "TeamIdentifier=ABCDE12345",
  "<key>team</key>",
  "<dict><key>id</key><string>ABCDE12345</string><key>name</key><string>Hong Gildong</string></dict>",
  "Account: gildong.hong@example.com",
  "** EXPORT SUCCEEDED **",
].join("\n");

test("기록에서 서명한 사람의 이름을 찾아낸다", () => {
  assert.deepEqual(privateNames(EXPORT_LOG), ["Hong Gildong"]);
  assert.deepEqual(privateNames("Authority=iPhone Distribution: 홍길동 (ZYXWV98765)\nAuthority=Apple Root CA\n"), ["홍길동"]);
  assert.deepEqual(privateNames("Authority=Apple Development: Kim Cheolsu (AAAAA11111)\n"), ["Kim Cheolsu"]);
  assert.deepEqual(privateNames("<key>team</key>\n\t<dict>\n\t\t<key>id</key>\n\t\t<string>ABCDE12345</string>\n\t\t<key>name</key>\n\t\t<string>Hong Gildong</string>\n\t</dict>"), ["Hong Gildong"]);
  assert.deepEqual(privateNames("** ARCHIVE SUCCEEDED **\n"), []);
});

test("Xcode가 팀을 이름으로 부르는 글에서도 이름을 찾아낸다", () => {
  const refused = 'error: exportArchive: Team "Hong Gildong" does not have permission to create "iOS App Store" provisioning profiles.';
  assert.deepEqual(privateNames(refused), ["Hong Gildong"]);
  assert.deepEqual(privateNames("<IDEProvisioningBasicTeam: 0x600; teamID='ABCDE12345', teamName='Hong Gildong'>"), ["Hong Gildong"]);
  assert.deepEqual(privateNames('No signing identity for "Hong Gildong" (ABCDE12345)'), ["Hong Gildong"]);
});

test("따옴표 안의 팀 번호나 다른 글은 이름으로 치지 않는다", () => {
  assert.deepEqual(privateNames('error: No Account for Team "ABCDE12345". Add a new account in Accounts settings.'), []);
  assert.deepEqual(privateNames('error: Signing for "App" requires a development team.\n"App.app" requires a provisioning profile.'), []);
  assert.deepEqual(privateNames("teamID='0000000000', teamName='(null)'"), []);
});

test("이름, 팀 번호, 키 번호, 발급자 번호, 메일 주소를 가린다", () => {
  const known = [...KNOWN, ...privateNames(EXPORT_LOG).map((value) => ({ value, label: "이름" }))];
  const text = redact(EXPORT_LOG, known);
  for (const secret of ["Hong", "Gildong", "ABCDE12345", "KEYID12345", "11111111-2222", "gildong.hong", "example.com"]) {
    assert.ok(!text.includes(secret), `${secret}이 남아 있습니다:\n${text}`);
  }
  assert.match(text, /AuthKey_<키 번호>\.p8 -authenticationKeyID <키 번호> -authenticationKeyIssuerID <발급자 번호>/);
  assert.match(text, /Signing Identity: {5}"Apple Distribution: <이름> \(<팀 번호>\)"/);
  assert.match(text, /^TeamIdentifier=<팀 번호>$/m);
  assert.match(text, /<key>name<\/key><string><이름><\/string>/);
  assert.match(text, /^Account: <메일>$/m);
  assert.match(text, /^\*\* EXPORT SUCCEEDED \*\*$/m);
});

test("미리 알지 못한 이름과 팀 번호도 서명 이름 자리에 있으면 가린다", () => {
  const text = redact('error: No signing certificate "Apple Distribution: Lee Younghee (QQQQQ22222)" found', []);
  assert.equal(text, 'error: No signing certificate "Apple Distribution: <이름> (<팀 번호>)" found');
});

test("키 파일의 내용이나 이름표가 섞여 들어와도 가린다", () => {
  const token = apiToken({ keyId: "KEYID12345", issuerId: "issuer", key: PEM });
  const text = redact(`authorization: Bearer ${token}\n${PEM}끝\n`, []);
  assert.equal(text, "authorization: Bearer <이름표>\n<키>\n끝\n");
});

test("가릴 것이 없는 글은 그대로 둔다", () => {
  const log = "CompileSwift normal arm64 (in target 'App' from project 'App')\n** ARCHIVE SUCCEEDED **\n앱 식별자: com.meslap.books\n";
  assert.equal(redact(log, [{ value: "", label: "키 번호" }, ...KNOWN]), log);
});

// 2026-12-26 연습 실행의 기록에서 가져온 줄들. 그림 파일 이름의 "@2x"를 메일 주소로 보고 가린 적이 있다.
test("그림 파일 이름(@2x.png)은 메일 주소로 보지 않는다", () => {
  const log = [
    "note: Emplaced /Users/runner/work/_temp/made/build/Applications/App.app/AppIcon60x60@2x.png (in target 'App' from project 'App')",
    "아이콘 파일: AppIcon60x60@2x.png, AppIcon76x76@2x~ipad.png",
    "LaunchImage@3x.png",
  ].join("\n");
  assert.equal(redact(log, KNOWN), log);
  assert.equal(redact("Account: gildong.hong@example.com (AppIcon60x60@2x.png)", []), "Account: <메일> (AppIcon60x60@2x.png)");
  // 그림 파일 이름이 아니면, 주소의 뒤쪽이 숫자와 x로 시작해도 메일 주소로 보고 가린다.
  assert.equal(redact("gildong@2x.kr, gildong@2x.png.example.com, gildong@3x.company", []), "<메일>, <메일>, <메일>");
});

// 이름이 아는 꼴로 한 번도 나오지 않으면 찾지 못한다. 그래서 가린 사본도 공개되지 않는 곳에만 둔다.
test("처음 보는 꼴로만 적힌 이름은 찾지 못한다", () => {
  assert.deepEqual(privateNames("error: exportArchive: The data couldn’t be read. (Hong Gildong, ABCDE12345)"), []);
});

// ── 실패한 까닭을 쉬운 말로 ─────────────────────────────────────────────────────────

test("관리자 권한이 없는 키라서 서명을 받지 못했으면 그렇게 알린다", () => {
  const messages = explain("2026-12-26 xcodebuild[1:2] [MT] IDEDistribution: ...\nerror: exportArchive: Cloud signing permission error\n\n** EXPORT FAILED **\n");
  assert.equal(messages.length, 1);
  assert.match(messages[0], /Admin/);
});

test("Xcode가 설정 값을 받지 않았으면 어느 항목인지 알린다", () => {
  const messages = explain("error: exportArchive: exportOptionsPlist error for key 'method': expected one of {app-store-connect, release-testing} but found app-store\n");
  assert.equal(messages.length, 1);
  assert.match(messages[0], /method/);
});

test("이미 올린 빌드 번호라서 받지 않았으면 번호를 올리라고 알린다", () => {
  for (const line of [
    "ERROR ITMS-90189: Redundant Binary Upload. You've already uploaded a build with build number '1' for version number '1.0'.",
    "The bundle version must be higher than the previously uploaded version: '1'.",
  ]) {
    const messages = explain(`${line}\n** EXPORT FAILED **\n`);
    assert.equal(messages.length, 1, line);
    assert.match(messages[0], /build/);
  }
});

test("같은 까닭이 여러 번 나와도 한 번만 알리고, 모르는 까닭은 지어내지 않는다", () => {
  assert.equal(explain("error: exportArchive: Cloud signing permission error\nerror: exportArchive: Cloud signing permission error\n").length, 1);
  assert.deepEqual(explain("error: exportArchive: The data couldn’t be read because it isn’t in the correct format.\n"), []);
  assert.deepEqual(explain(""), []);
});

// ── 받은 서명 살펴보기 (codesign -dvv가 내놓는 글) ──────────────────────────────────

const signature = (lines) =>
  ["Executable=/private/tmp/ipa/Payload/App.app/App", `Identifier=${config.appId}`, "Format=app bundle with Mach-O thin (arm64)", ...lines, "Sealed Resources version=2 rules=10 files=512"].join("\n");
const SIGNED = signature([
  "Authority=Apple Distribution: Hong Gildong (ABCDE12345)",
  "Authority=Apple Worldwide Developer Relations Certification Authority",
  "Authority=Apple Root CA",
  "TeamIdentifier=ABCDE12345",
]);
const WANT = { appId: config.appId, teamId: "ABCDE12345" };

test("배포용 인증서로 서명되고 앱 식별자와 팀이 맞으면 문제를 찾지 않는다", () => {
  assert.deepEqual(signatureProblems(SIGNED, WANT), []);
  assert.deepEqual(signatureProblems(SIGNED.replace("Apple Distribution", "iPhone Distribution"), WANT), []);
});

test("임시 서명 그대로이면 Apple의 서명을 받지 못했다고 알린다", () => {
  const problems = signatureProblems(signature(["Signature=adhoc", "TeamIdentifier=not set"]), WANT);
  assert.match(problems.join("\n"), /Apple의 서명을 받지 못했습니다/);
});

test("개발용 인증서로 서명되었으면 알린다", () => {
  const problems = signatureProblems(SIGNED.replace("Apple Distribution", "Apple Development"), WANT);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /배포용/);
});

test("앱 식별자나 팀이 다르면 알린다", () => {
  assert.match(signatureProblems(SIGNED.replace(`Identifier=${config.appId}`, "Identifier=com.example.other"), WANT)[0], /앱 식별자/);
  assert.match(signatureProblems(SIGNED.replace("TeamIdentifier=ABCDE12345", "TeamIdentifier=OTHER00000"), WANT)[0], /팀/);
});

test("서명을 살펴본 글에는 이름과 팀 번호를 넣지 않는다", () => {
  const texts = [
    SIGNED.replace("Apple Distribution", "Apple Development"),
    SIGNED.replace("TeamIdentifier=ABCDE12345", "TeamIdentifier=OTHER00000"),
    signature(["Signature=adhoc"]),
  ];
  for (const text of texts) {
    assert.doesNotMatch(signatureProblems(text, WANT).join("\n"), /Hong|Gildong|ABCDE12345|OTHER00000/);
  }
});

// ── 처음부터 끝까지 (scripts/ios-upload.sh) ─────────────────────────────────────────
// 맥의 도구(xcodebuild, plutil, lipo, unzip, codesign) 자리에 대역(scripts/fake-mac)을 세우고 스크립트를 실제로 돌린다.
// Apple 자리에는 이 시험이 띄운 서버가 답한다. 대역이 내놓는 글에는 이름과 번호가 들어 있다.

const HERE = dirname(fileURLToPath(import.meta.url));
const SECRETS = { ASC_KEY_ID: "KEYID12345", ASC_ISSUER_ID: "11111111-2222-3333-4444-555555555555", ASC_KEY_P8: PEM };
// 누구나 보는 화면과 결과 파일 어디에도 나오면 안 되는 것.
const PRIVATE = ["Hong", "Gildong", "ABCDE12345", SECRETS.ASC_KEY_ID, SECRETS.ASC_ISSUER_ID, PEM.split("\n")[1]];
const INFO = {
  CFBundleIdentifier: config.appId,
  CFBundleDisplayName: config.appName,
  CFBundleExecutable: "App",
  CFBundleShortVersionString: "1.0",
  CFBundleVersion: "@BUILD@",
  CFBundleIcons: { CFBundlePrimaryIcon: { CFBundleIconFiles: ["AppIcon60x60"], CFBundleIconName: "AppIcon" } },
  CFBundleSupportedPlatforms: ["iPhoneOS"],
  DTPlatformName: "iphoneos",
  DTSDKName: "iphoneos26.5",
  DTXcode: "2660",
  DTXcodeBuild: "17F113",
  MinimumOSVersion: "16.0",
  UIDeviceFamily: [1],
  UILaunchStoryboardName: "LaunchScreen",
  UISupportedInterfaceOrientations: ["UIInterfaceOrientationPortrait"],
};
const PRIVACY = {
  NSPrivacyTracking: false,
  NSPrivacyAccessedAPITypes: [
    { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
  ],
};
const SUMMARY =
  "<plist><dict><key>App.ipa</key><array><dict><key>certificate</key><dict><key>type</key><string>Cloud Managed Apple Distribution</string></dict>" +
  "<key>team</key><dict><key>id</key><string>ABCDE12345</string><key>name</key><string>Hong Gildong</string></dict></dict></array></dict></plist>\n";

// 대역과 그 대역이 읽을 파일을 새 폴더에 차려 놓는다.
function stage() {
  const root = mkdtempSync(join(tmpdir(), "ios-upload-test-"));
  const place = { bin: join(root, "bin"), fake: join(root, "fake"), temp: join(root, "runner-temp"), out: join(root, "out") };
  cpSync(join(HERE, "fake-mac"), place.bin, { recursive: true });
  for (const tool of readdirSync(place.bin)) chmodSync(join(place.bin, tool), 0o755);
  mkdirSync(place.fake);
  mkdirSync(place.temp);
  writeFileSync(join(place.fake, "calls.txt"), "");
  writeFileSync(join(place.fake, "help.txt"), HELP);
  writeFileSync(join(place.fake, "Info.json"), JSON.stringify(INFO));
  writeFileSync(join(place.fake, "Privacy.json"), JSON.stringify(PRIVACY));
  writeFileSync(join(place.fake, "summary.plist"), SUMMARY);
  writeFileSync(join(place.fake, "signature-ok.txt"), `${SIGNED}\n`);
  writeFileSync(join(place.fake, "signature-adhoc.txt"), `${signature(["Signature=adhoc", "TeamIdentifier=not set"])}\n`);
  return place;
}

// 스크립트를 돌리고 본 것을 모아 준다. apple은 "GET 주소"마다 [상태, 내용]이다.
function run(script, { env = {}, apple = {}, arrange = () => {} } = {}) {
  const place = stage();
  arrange(place);
  return new Promise((resolve) => {
    const asked = [];
    const server = createServer((request, response) => {
      let sent = "";
      request.on("data", (chunk) => (sent += chunk));
      request.on("end", () => {
        const call = `${request.method} ${decodeURIComponent(request.url)}`;
        asked.push({ call, token: request.headers.authorization, body: sent ? JSON.parse(sent) : undefined });
        const [status, content] = apple[call] ?? [404, { errors: [{ status: "404", code: "NOT_FOUND" }] }];
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(content));
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const all = {
        PATH: `${place.bin}:${process.env.PATH}`,
        RUNNER_TEMP: place.temp,
        FAKE: place.fake,
        ASC_API_BASE: `http://127.0.0.1:${server.address().port}`,
        ...env,
      };
      execFile("bash", [join(HERE, script), place.out], { env: all }, (error, stdout, stderr) => {
        server.close();
        const files = {};
        try {
          for (const name of readdirSync(place.out)) {
            if (statSync(join(place.out, name)).isFile()) files[name] = readFileSync(join(place.out, name), "utf8");
          }
        } catch {
          // 결과 폴더를 만들기도 전에 끝났으면 파일이 없다.
        }
        const calls = readFileSync(join(place.fake, "calls.txt"), "utf8").split("\n").filter(Boolean);
        resolve({ code: error ? error.code : 0, shown: stdout + stderr, files, calls, asked, place });
      });
    });
  });
}

const upload = (action, options = {}) =>
  run("ios-upload.sh", { ...options, env: { ACTION: action, BUILD: "7", ...options.env } });
const called = (result, word) => result.calls.filter((call) => ` ${call} `.includes(` ${word} `));

function nothingPrivate(result) {
  for (const [where, text] of Object.entries({ 화면: result.shown, ...result.files })) {
    for (const word of PRIVATE) assert.ok(!text.includes(word), `${where}에 가려야 할 글(${word.slice(0, 6)}…)이 드러났습니다:\n${text}`);
  }
}

// 스크립트가 끝나면 키 파일과 가리지 않은 기록이 남아 있지 않아야 한다.
const nothingLeft = (result) => assert.deepEqual(readdirSync(result.place.temp), []);

const REGISTERED = { [BUNDLES]: [200, { data: [bundle(config.appId)] }] };

test("연습: Apple에 아무것도 보내지 않고, 올릴 때와 같은 모양으로 앱을 만들어 본다", async () => {
  const result = await upload("rehearse");
  assert.equal(result.code, 0, result.shown);
  assert.deepEqual(result.asked, []);
  const [archive] = called(result, "archive");
  for (const setting of [
    "CODE_SIGN_IDENTITY=-",
    "AD_HOC_CODE_SIGNING_ALLOWED=YES",
    "CODE_SIGN_STYLE=Automatic",
    "DEVELOPMENT_TEAM=0000000000",
    "CURRENT_PROJECT_VERSION=7",
  ]) {
    assert.ok(` ${archive} `.includes(` ${setting} `), `${setting}이 없습니다: ${archive}`);
  }
  assert.doesNotMatch(archive, /CODE_SIGNING_ALLOWED=NO/);
  assert.match(result.files["device.txt"], /\(빌드 번호 7\)/);
  assert.match(result.files["xcode.txt"], /Xcode 26\.6/);
  assert.equal(result.files["xcodebuild-help.txt"], HELP);
  assert.match(result.shown, /Apple에는 아무것도 보내지 않았습니다/);
  nothingLeft(result);
});

test("연습: 키 없이 내보내기를 해 보아 설정 파일을 Xcode가 받는지 본다", async () => {
  const result = await upload("rehearse");
  const exports = called(result, "-exportArchive");
  assert.equal(exports.length, 1);
  assert.doesNotMatch(exports[0], /-authenticationKey|-allowProvisioningUpdates/);
  const used = readFileSync(join(result.place.fake, "used-options.plist"), "utf8");
  assert.equal(used, plist(exportSettings({ action: "rehearse", teamId: "0000000000" })));
  assert.match(used, /<key>destination<\/key>\n\t<string>export<\/string>/);
  assert.equal(called(result, "-lint").length, 1);
  assert.match(result.shown, /설정 파일이 틀렸다는 글은 없었습니다/);
  assert.match(result.files["export-rehearsal.log.txt"], /^error: exportArchive No profiles for 'com\.meslap\.books' were found$/m);
  // Xcode가 따로 남긴 자세한 기록도 모아 둔다.
  assert.match(result.files["export-IDEDistribution.standard.log.txt"], /teamID='0000000000', teamName='\(null\)'/);
});

test("연습: Xcode가 설정 값을 받지 않으면 실패로 알린다", async () => {
  const result = await upload("rehearse", { env: { FAKE_EXPORT: "badplist" } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /method 값을 이 Xcode가 받지 않습니다/);
  assert.doesNotMatch(result.shown, /아무것도 보내지 않았습니다/);
});

test("이 Xcode가 모르는 설정 항목이 있으면 앱을 만들기 전에 멈춘다", async () => {
  const older = (place) => writeFileSync(join(place.fake, "help.txt"), HELP.replace("\ttestFlightInternalTestingOnly : Bool", ""));
  const result = await upload("rehearse", { arrange: older });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /testFlightInternalTestingOnly/);
  assert.deepEqual(called(result, "archive"), []);
});

test("맥이 설정 파일을 읽지 못하면 앱을 만들기 전에 멈춘다", async () => {
  const result = await upload("rehearse", { env: { FAKE_LINT: "bad" } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /설정 파일을 맥이 읽지 못합니다/);
  assert.deepEqual(called(result, "archive"), []);
});

test("앱에 빌드 번호가 들어가지 않았으면 멈춘다", async () => {
  const result = await upload("rehearse", { env: { FAKE_BUILD: "1" } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /빌드 번호 7이 들어가지 않았습니다/);
  assert.deepEqual(called(result, "-exportArchive"), []);
});

test("할 일이나 빌드 번호가 잘못 넘어오면 아무것도 하지 않는다", async () => {
  for (const env of [{ ACTION: "none" }, { ACTION: "publish" }, { ACTION: "" }, { BUILD: "" }, { BUILD: "1.2" }, { BUILD: "07" }]) {
    const result = await upload("upload", { env: { ...SECRETS, ...env } });
    assert.equal(result.code, 2, JSON.stringify(env) + result.shown);
    assert.deepEqual(result.calls, []);
    assert.deepEqual(result.asked, []);
  }
});

test("서명 받아 보기: Apple 키를 넣어 두지 않았으면 빠진 이름을 알리고 멈춘다", async () => {
  const none = await upload("sign");
  assert.equal(none.code, 1, none.shown);
  assert.match(none.shown, /ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8/);
  assert.match(none.shown, /Settings > Secrets and variables > Actions/);
  const one = await upload("upload", { env: { ...SECRETS, ASC_KEY_P8: "" } });
  assert.equal(one.code, 1, one.shown);
  assert.match(one.shown, /없습니다: ASC_KEY_P8$/m);
  for (const result of [none, one]) {
    assert.deepEqual(called(result, "archive"), []);
    assert.deepEqual(result.asked, []);
    nothingPrivate(result);
  }
});

test("서명 받아 보기: 넣어 둔 키가 Apple 키가 아니면 Apple에 묻기 전에 멈춘다", async () => {
  const result = await upload("sign", { env: { ...SECRETS, ASC_KEY_P8: "잘못 붙여 넣은 글 abcdefgh12345678" } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /ASC_KEY_P8이 Apple에서 내려받은 키 파일/);
  assert.doesNotMatch(result.shown, /abcdefgh12345678/);
  assert.deepEqual(result.asked, []);
  assert.deepEqual(called(result, "archive"), []);
  nothingLeft(result);
});

test("서명 받아 보기: 번호에 붙어 온 빈칸과 줄바꿈은 떼고 쓰고, 다른 글자가 섞였으면 멈춘다", async () => {
  const apple = { ...REGISTERED, [APPS]: [200, { data: [] }] };
  const spaced = await upload("sign", { apple, env: { ...SECRETS, ASC_KEY_ID: " KEYID12345\n", ASC_ISSUER_ID: `${SECRETS.ASC_ISSUER_ID}\r\n` } });
  assert.equal(spaced.code, 0, spaced.shown);
  assert.match(called(spaced, "-exportArchive")[0], / -authenticationKeyID KEYID12345 -authenticationKeyIssuerID 11111111-2222-3333-4444-555555555555$/);
  for (const env of [{ ASC_KEY_ID: "KEY/../ID" }, { ASC_ISSUER_ID: "1111_2222;" }]) {
    const result = await upload("sign", { apple, env: { ...SECRETS, ...env } });
    assert.equal(result.code, 1, result.shown);
    assert.match(result.shown, new RegExp(`${Object.keys(env)[0]}에 쓸 수 없는 글자`));
    assert.deepEqual(result.asked, []);
  }
});

test("서명 받아 보기: 앱 식별자를 등록하고, 그 팀으로 앱을 만들어 Apple의 서명을 받되 올리지는 않는다", async () => {
  const result = await upload("sign", {
    env: SECRETS,
    apple: { [BUNDLES]: [200, { data: [] }], [REGISTER]: [201, { data: bundle(config.appId) }], [APPS]: [200, { data: [] }] },
  });
  assert.equal(result.code, 0, result.shown);

  // Apple에 물은 것: 이름표는 넣어 둔 키로 서명되어 있다.
  assert.deepEqual(
    result.asked.map((request) => request.call),
    [BUNDLES, REGISTER, APPS],
  );
  assert.deepEqual(result.asked[1].body, {
    data: { type: "bundleIds", attributes: { identifier: config.appId, name: "MeslapBooks", platform: "IOS" } },
  });
  for (const request of result.asked) {
    const [head, claims, signed] = request.token.replace(/^Bearer /, "").split(".");
    assert.equal(JSON.parse(Buffer.from(head, "base64url")).kid, SECRETS.ASC_KEY_ID);
    assert.equal(JSON.parse(Buffer.from(claims, "base64url")).iss, SECRETS.ASC_ISSUER_ID);
    assert.ok(verify("sha256", Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signed, "base64url")));
  }

  // 앱은 Apple이 알려 준 팀으로 만든다.
  const [archive] = called(result, "archive");
  assert.ok(` ${archive} `.includes(" DEVELOPMENT_TEAM=ABCDE12345 "), archive);
  assert.ok(` ${archive} `.includes(" CURRENT_PROJECT_VERSION=7 "), archive);

  // 내보낼 때 키를 주어 Apple이 서명하게 한다. 보내는 곳은 파일이다.
  const exports = called(result, "-exportArchive");
  assert.equal(exports.length, 1);
  assert.match(
    exports[0],
    / -allowProvisioningUpdates -authenticationKeyPath \S+\/AuthKey_KEYID12345\.p8 -authenticationKeyID KEYID12345 -authenticationKeyIssuerID 11111111-2222-3333-4444-555555555555$/,
  );
  assert.equal(readFileSync(join(result.place.fake, "used-key.p8"), "utf8"), PEM);
  assert.equal(
    readFileSync(join(result.place.fake, "used-options.plist"), "utf8"),
    plist(exportSettings({ action: "sign", teamId: "ABCDE12345" })),
  );

  // 받은 서명을 살펴보고 알린다.
  assert.equal(called(result, "-dvv").length, 1);
  assert.match(result.shown, /앱 식별자 .+를 Apple에 등록했습니다/);
  assert.match(result.shown, /배포용 인증서로 서명되었고/);
  assert.match(result.shown, /Apple에 올리지는 않았습니다/);
  assert.doesNotMatch(result.shown, /Apple에 올렸습니다/);
});

test("서명 받아 보기: 화면과 결과 파일에는 이름과 번호가 드러나지 않고, 가린 사본이 남는다", async () => {
  const result = await upload("sign", { env: SECRETS, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 0, result.shown);
  nothingPrivate(result);
  nothingLeft(result);
  assert.match(result.files["export.log.txt"], /Signing Identity: {5}"Apple Distribution: <이름> \(<팀 번호>\)"/);
  assert.match(result.files["export-DistributionSummary.plist.txt"], /Cloud Managed Apple Distribution.*<string><팀 번호><\/string>.*<string><이름><\/string>/);
  assert.match(result.files["signature.log.txt"], /^TeamIdentifier=<팀 번호>$/m);
  assert.match(result.files["entitlements.log.txt"], /<팀 번호>\.com\.meslap\.books.*beta-reports-active/);
  assert.match(result.files["ExportOptions.plist.txt"], /<key>teamID<\/key>\n\t<string><팀 번호><\/string>/);
  assert.match(result.files["archive.log.txt"], /ARCHIVE SUCCEEDED/);
  assert.equal(result.files["api.log.txt"], `${BUNDLES} → 200\n${APPS} → 200\n`);
  // Xcode가 불린 말을 기록에 적어 두었더라도 키 번호와 발급자 번호는 가려진다.
  assert.match(
    result.files["export-IDEDistribution.standard.log.txt"],
    /\/AuthKey_<키 번호>\.p8 -authenticationKeyID <키 번호> -authenticationKeyIssuerID <발급자 번호>$/m,
  );
});

test("서명 받아 보기: 관리자 권한이 없는 키라서 서명을 받지 못하면 까닭을 쉬운 말로 알린다", async () => {
  const result = await upload("sign", { env: { ...SECRETS, FAKE_EXPORT: "denied" }, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /서명을 받지 못했습니다/);
  assert.match(result.shown, /Admin/);
  assert.deepEqual(called(result, "-dvv"), []);
  nothingPrivate(result);
  nothingLeft(result);
  assert.match(result.files["export.log.txt"], /Cloud signing permission error\nerror: exportArchive: Team "<이름>" does not have permission/);
  // 이름이 어떤 꼴로 적혔는지 모르는 줄에서도, 다른 줄에서 알아낸 이름은 가린다.
  assert.match(result.files["export-IDEDistribution.standard.log.txt"], /^Resolved team: <이름> \/ <팀 번호>$/m);
  assert.match(result.files["export-IDEDistribution.standard.log.txt"], /teamID='<팀 번호>', teamName='<이름>'/);
});

test("서명 받아 보기: 모르는 까닭으로 실패하면 지어내지 않고 기록을 읽어야 한다고 알린다", async () => {
  const result = await upload("sign", { env: { ...SECRETS, FAKE_EXPORT: "strange" }, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /까닭을 바로 알 수 없습니다/);
  // Xcode가 쓴 글에는 이름이 처음 보는 꼴로 적혀 있지만, 자세한 기록(teamName='...')에서 알아낸 이름이라 함께 가려진다.
  nothingPrivate(result);
  nothingLeft(result);
  assert.match(result.files["export.log.txt"], /The data couldn’t be read\. \(<이름>, <팀 번호>\)/);
});

test("서명 받아 보기: 받은 서명이 배포용이 아니면 실패로 알린다", async () => {
  const result = await upload("sign", { env: { ...SECRETS, FAKE_SIGNATURE: "adhoc" }, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /Apple의 서명을 받지 못했습니다/);
  assert.doesNotMatch(result.shown, /Apple에 올리지는 않았습니다/);
});

test("서명 받아 보기: Apple이 키를 받아 주지 않으면 앱을 만들지 않는다", async () => {
  const apple = { [BUNDLES]: [401, { errors: [{ status: "401", detail: "Apple이 보낸 까닭" }] }] };
  const result = await upload("sign", { env: SECRETS, apple });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /Apple이 키를 받아 주지 않았습니다\(401\)/);
  assert.deepEqual(called(result, "archive"), []);
  // Apple이 보낸 글은 화면에 옮기지 않고, 까닭을 읽을 수 있게 기록에만 남긴다.
  assert.doesNotMatch(result.shown, /Apple이 보낸 까닭/);
  assert.match(result.files["api.log.txt"], / → 401 \{"errors":\[\{"status":"401","detail":"Apple이 보낸 까닭"/);
  nothingPrivate(result);
  nothingLeft(result);
});

test("앱을 만들지 못하면 Xcode가 쓴 글을 옮기지 않고 알린다", async () => {
  const result = await upload("sign", { env: { ...SECRETS, FAKE_ARCHIVE: "fail" }, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /앱을 만들지 못했습니다/);
  assert.deepEqual(called(result, "-exportArchive"), []);
  nothingPrivate(result);
  nothingLeft(result);
  assert.match(result.files["archive.log.txt"], /No Account for Team "<팀 번호>"\. Add a new account/);
});

test("올리기: App Store Connect에 앱이 없으면 앱을 만들지 않고 멈춘다", async () => {
  const result = await upload("upload", { env: SECRETS, apple: { ...REGISTERED, [APPS]: [200, { data: [] }] } });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /아직 앱이 없습니다/);
  assert.deepEqual(called(result, "archive"), []);
});

test("올리기: 서명을 받아 Apple로 보내고, 올린 빌드 번호를 알린다", async () => {
  const result = await upload("upload", { env: SECRETS, apple: { ...REGISTERED, [APPS]: [200, { data: [app(config.appId)] }] } });
  assert.equal(result.code, 0, result.shown);
  assert.deepEqual(
    result.asked.map((request) => request.call),
    [BUNDLES, APPS],
  );
  assert.equal(
    readFileSync(join(result.place.fake, "used-options.plist"), "utf8"),
    plist(exportSettings({ action: "upload", teamId: "ABCDE12345" })),
  );
  assert.match(called(result, "-exportArchive")[0], / -allowProvisioningUpdates -authenticationKeyPath /);
  assert.match(result.shown, /Apple에 올렸습니다 \(빌드 번호 7\)/);
  assert.match(result.files["export.log.txt"], /Uploaded App/);
  nothingPrivate(result);
  nothingLeft(result);
});

test("올리기: 받지 않은 까닭을 쉬운 말로 알리고, 올렸다고 하지 않는다", async () => {
  const result = await upload("upload", {
    env: { ...SECRETS, FAKE_EXPORT: "denied" },
    apple: { ...REGISTERED, [APPS]: [200, { data: [app(config.appId)] }] },
  });
  assert.equal(result.code, 1, result.shown);
  assert.match(result.shown, /올리지 못했습니다/);
  assert.match(result.shown, /Admin/);
  assert.doesNotMatch(result.shown, /Apple에 올렸습니다/);
});

// ── 실제 아이폰용으로 만들기 (scripts/ios-device-build.sh) ──────────────────────────

test("평소처럼 부르면 서명 없이, 프로젝트에 적힌 빌드 번호로 만든다", async () => {
  const result = await run("ios-device-build.sh");
  assert.equal(result.code, 0, result.shown);
  const [archive] = called(result, "archive");
  assert.ok(` ${archive} `.includes(" CODE_SIGNING_ALLOWED=NO "), archive);
  assert.doesNotMatch(archive, /CODE_SIGN_IDENTITY|AD_HOC|DEVELOPMENT_TEAM|CURRENT_PROJECT_VERSION|CODE_SIGN_STYLE/);
  assert.match(result.files["device.txt"], /\(빌드 번호 1\)/);
  assert.match(result.shown, /문제를 찾지 못했습니다/);
});

test("임시 서명으로 만들라고 하면 팀과 빌드 번호를 Xcode에 넘긴다", async () => {
  const result = await run("ios-device-build.sh", { env: { SIGN: "adhoc", TEAM: "ZYXWV98765", BUILD_NUMBER: "12" } });
  assert.equal(result.code, 0, result.shown);
  assert.match(
    called(result, "archive")[0],
    / archive CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM=ZYXWV98765 CURRENT_PROJECT_VERSION=12$/,
  );
  assert.match(result.files["device.txt"], /\(빌드 번호 12\)/);
});

test("임시 서명에 팀이 없거나 모르는 서명 방법이면 만들지 않는다", async () => {
  for (const env of [{ SIGN: "adhoc" }, { SIGN: "manual", TEAM: "ZYXWV98765" }]) {
    const result = await run("ios-device-build.sh", { env });
    assert.notEqual(result.code, 0, JSON.stringify(env));
    assert.deepEqual(called(result, "archive"), []);
  }
});

// ── 명령으로 청 읽기 (GitHub의 첫 단계) ─────────────────────────────────────────────

function request(text) {
  const folder = mkdtempSync(join(tmpdir(), "ios-upload-request-"));
  writeFileSync(join(folder, "request.txt"), text);
  writeFileSync(join(folder, "output.txt"), "");
  return new Promise((resolve) => {
    const env = { PATH: process.env.PATH, GITHUB_OUTPUT: join(folder, "output.txt") };
    execFile(process.execPath, [join(HERE, "ios-upload.mjs"), "request", join(folder, "request.txt")], { env }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, stdout, stderr, written: readFileSync(join(folder, "output.txt"), "utf8") });
    });
  });
}

test("명령: 청한 일과 빌드 번호를 다음 단계에 넘긴다", async () => {
  const result = await request("# 설명\naction=upload\nbuild=7\n");
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.written, "action=upload\nbuild=7\n");
  assert.match(result.stdout, /upload.*7/);
});

test("명령: 잘못 적힌 청이면 실패로 끝나고 아무것도 넘기지 않는다", async () => {
  const result = await request("action=publish\nbuild=7\n");
  assert.equal(result.code, 1);
  assert.equal(result.written, "");
  assert.match(result.stderr, /action은 none, rehearse, sign, upload 가운데 하나/);
});

// ── GitHub 설정 (.github/workflows/ios-upload.yml) ─────────────────────────────────
// 이 저장소와 GitHub의 실행 기록은 누구나 본다. 그래서 Apple 키를 받는 단계와 화면에 찍히는 글을 좁게 묶어 둔다.

const workflow = () => readFileSync(new URL("../../.github/workflows/ios-upload.yml", import.meta.url), "utf8");

// 맨 바깥 항목 하나(on, permissions, jobs...)의 글.
const section = (text, name) => text.match(new RegExp(`^${name}:.*\\n(?:(?:[ #].*)?\\n)*`, "m"))?.[0] ?? "";

// 단계들. 단계는 여섯 칸 들여 쓴 "- "로 시작하고, 들여쓰기가 얕아지면 끝난다.
function steps(text) {
  const found = [];
  let current = null;
  for (const line of text.split("\n")) {
    if (/^ {6}- /.test(line)) found.push((current = [line]));
    else if (/^ {0,6}\S/.test(line)) current = null;
    else if (current) current.push(line);
  }
  return found.map((lines) => lines.join("\n").trimEnd());
}
// 단계가 돌리는 명령 글 (run: 뒤의 것).
const commands = (step) => step.match(/^ {8}run:([\s\S]*)$/m)?.[1] ?? "";
const named = (text, name) => steps(text).filter((step) => step.startsWith(`      - name: ${name}\n`));

test("올리기 설정: claude/로 시작하는 가지에서 청 파일을 고쳤을 때만 돈다", () => {
  assert.equal(section(workflow(), "on"), 'on:\n  push:\n    branches: ["claude/**"]\n    paths: [".github/ios-upload.txt"]\n\n');
});

test("올리기 설정: 청이 none이면 맥을 쓰지 않고, 청 파일이 잘못 적혔으면 시작하지 않는다", () => {
  const jobs = section(workflow(), "jobs");
  assert.match(jobs, /^ {2}upload:\n(?: {4}.*\n)*? {4}needs: request\n {4}if: needs\.request\.outputs\.action != 'none'\n/m);
  const [read] = named(workflow(), "읽기");
  assert.match(read, /^ {8}id: read\n {8}run: node web\/scripts\/ios-upload\.mjs request \.github\/ios-upload\.txt$/m);
  assert.match(jobs, /^ {6}action: \$\{\{ steps\.read\.outputs\.action \}\}\n {6}build: \$\{\{ steps\.read\.outputs\.build \}\}$/m);
});

test("올리기 설정: Apple 키는 올리는 단계 하나에만, 환경 변수로만 준다", () => {
  const text = workflow();
  const withKeys = steps(text).filter((step) => step.includes("secrets."));
  assert.deepEqual(withKeys, named(text, "Apple에 올리기"));
  assert.equal(withKeys.length, 1);
  assert.deepEqual(
    [...text.matchAll(/^(.*)secrets\.(\w+)(.*)$/gm)].map((match) => match[0].trim()),
    ["ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_P8"].map((name) => `${name}: \${{ secrets.${name} }}`),
  );
  assert.doesNotMatch(commands(withKeys[0]), /secrets/);
});

test("올리기 설정: 키를 받는 단계는 올리는 스크립트만 돌린다", () => {
  const [step] = named(workflow(), "Apple에 올리기");
  // 스크립트는 자기가 쓴 글만 화면에 내보낸다. Xcode와 Apple이 쓴 글을 화면에 찍는 명령이 이 단계에 끼어들면 안 된다.
  assert.equal(commands(step), ' bash scripts/ios-upload.sh "$OUT" 2>&1 | tee "$OUT/4-upload.log.txt"');
});

test("올리기 설정: 청에 적힌 값과 GitHub이 채우는 값은 명령 글에 끼워 넣지 않는다", () => {
  const all = steps(workflow());
  assert.ok(all.length >= 8, `단계를 ${all.length}개밖에 찾지 못했습니다`);
  for (const step of all) assert.doesNotMatch(commands(step), /\$\{\{/, step);
  assert.match(section(workflow(), "jobs"), /^ {6}ACTION: \$\{\{ needs\.request\.outputs\.action \}\}\n {6}BUILD: \$\{\{ needs\.request\.outputs\.build \}\}$/m);
});

test("올리기 설정: 기록은 공개되지 않는 초안 릴리스에만 올린다", () => {
  const text = workflow();
  // 공개 저장소의 artifact는 GitHub에 로그인한 누구나 내려받을 수 있다.
  assert.doesNotMatch(text, /upload-artifact|actions\/cache\/save|GITHUB_STEP_SUMMARY/);
  const creates = [...text.matchAll(/gh release create .*/g)].map((match) => match[0]);
  assert.equal(creates.length, 1);
  assert.match(creates[0], / --draft /);
  assert.match(section(text, "permissions"), /^permissions:\n {2}contents: read\n/);
});
