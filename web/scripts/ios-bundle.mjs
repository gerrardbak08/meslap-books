// 실제 아이폰용으로 만든 앱(App.app)이 앱스토어에 올릴 수 있는 모양인지 본다.
// 서명과 Apple의 심사는 여기서 보지 않는다.
// 쓰는 법(맥에서만): node scripts/ios-bundle.mjs <App.app 폴더>
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../capacitor.config.ts";

// 앱스토어는 버전과 빌드 번호를 숫자를 점으로 이은 세 마디까지만 받는다.
const VERSION = /^\d+(\.\d+){0,2}$/;
const DEFAULTS = "NSPrivacyAccessedAPICategoryUserDefaults";
// 시험용 코드(ios/App/App/CapacitorView.swift의 #if DEBUG 안)가 이름으로 불러 쓰는 기능들.
// Apple이 밖에 내놓지 않은 기능이라, 올릴 앱에 들어 있으면 심사에서 걸린다.
// 앱 코드가 쓰는 이름은 모두 여기 있어야 한다. npm test가 본다.
export const TEST_ONLY_NAMES = [
  "_computedUnobscuredSafeAreaInset",
  "_safeAreaShouldAffectObscuredInsets",
  "_scheduleForcedVisibleContentRectUpdate",
  "_killWebContentProcess",
  "_killWebContentProcessAndResetState",
];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 앱에서 읽은 것(bundle)에서 올릴 때 걸릴 문제를 찾아 글로 돌려준다. 없으면 빈 목록이다.
// want는 capacitor.config.ts에 적은 앱 식별자와 이름이다.
export function bundleProblems(bundle, want) {
  const { info, privacy, files, archs, testOnly } = bundle;
  const problems = [];
  const check = (ok, message) => {
    if (!ok) problems.push(message);
  };

  check(
    info.CFBundleIdentifier === want.appId,
    `앱 식별자가 설정(capacitor.config.ts의 ${want.appId})과 다릅니다: ${info.CFBundleIdentifier}`,
  );
  check(info.CFBundleDisplayName === want.appName, `앱 이름이 설정(${want.appName})과 다릅니다: ${info.CFBundleDisplayName}`);
  check(
    VERSION.test(info.CFBundleShortVersionString ?? ""),
    `버전은 숫자를 점으로 이은 세 마디까지여야 합니다: ${info.CFBundleShortVersionString}`,
  );
  check(
    VERSION.test(info.CFBundleVersion ?? ""),
    `빌드 번호는 숫자를 점으로 이은 세 마디까지여야 합니다: ${info.CFBundleVersion}`,
  );
  check(
    info.CFBundleIcons?.CFBundlePrimaryIcon?.CFBundleIconName,
    "아이콘 이름이 앱 정보에 없습니다. 앱스토어가 아이콘을 찾지 못합니다.",
  );
  check(files.includes("Assets.car"), "아이콘 묶음 파일(Assets.car)이 앱에 없습니다.");
  check(
    same(info.UIDeviceFamily, [1]),
    "아이폰 전용이 아닙니다. 아이패드용으로도 만들면 아이패드 화면과 가로 방향을 함께 내야 합니다.",
  );
  check(
    same(info.UISupportedInterfaceOrientations, ["UIInterfaceOrientationPortrait"]),
    `세로 방향만 켜져 있어야 합니다: ${(info.UISupportedInterfaceOrientations ?? []).join(", ")}`,
  );
  check(info.UILaunchStoryboardName || info.UILaunchScreen, "시작 화면이 없습니다.");
  check(
    info.DTPlatformName === "iphoneos" && same(info.CFBundleSupportedPlatforms, ["iPhoneOS"]),
    "실제 아이폰용이 아니라 가상 아이폰용으로 만든 앱입니다.",
  );
  check(same(archs, ["arm64"]), `아이폰이 쓰는 형식(arm64)만 들어 있어야 합니다: ${archs.join(", ") || "없음"}`);
  if (!privacy) {
    problems.push("개인정보 표시 파일(PrivacyInfo.xcprivacy)이 앱에 없습니다.");
  } else {
    check(
      (privacy.NSPrivacyAccessedAPITypes ?? []).some(
        (type) => type.NSPrivacyAccessedAPIType === DEFAULTS && type.NSPrivacyAccessedAPITypeReasons?.length > 0,
      ),
      "아이폰 보관함(UserDefaults)을 쓰는 까닭이 개인정보 표시에 없습니다.",
    );
  }
  check(files.includes("public/index.html"), "책과 화면 파일이 앱에 없습니다. npx cap sync ios를 먼저 실행합니다.");
  check(
    testOnly.length === 0,
    `시험할 때만 쓰는 기능이 올릴 앱에 들어 있습니다: ${testOnly.join(", ")}. Apple이 밖에 내놓지 않은 기능이라 심사에서 걸립니다.`,
  );
  return problems;
}

const plist = (file) => JSON.parse(execFileSync("plutil", ["-convert", "json", "-o", "-", file], { encoding: "utf8" }));

// 만들어진 앱 폴더에서 bundleProblems가 보는 것을 읽는다.
function readBundle(app) {
  const info = plist(join(app, "Info.plist"));
  const privacyFile = join(app, "PrivacyInfo.xcprivacy");
  const files = readdirSync(app);
  if (existsSync(join(app, "public", "index.html"))) files.push("public/index.html");
  const archs = execFileSync("lipo", ["-archs", join(app, info.CFBundleExecutable)], { encoding: "utf8" });
  // 앱의 실행 파일 안에 이름이 글자 그대로 남아 있는지 본다.
  const program = readFileSync(join(app, info.CFBundleExecutable));
  return {
    info,
    privacy: existsSync(privacyFile) ? plist(privacyFile) : null,
    files,
    archs: archs.trim().split(/\s+/).filter(Boolean),
    testOnly: TEST_ONLY_NAMES.filter((name) => program.includes(name)),
  };
}

const megabytes = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .reduce((sum, entry) => sum + statSync(join(entry.parentPath, entry.name)).size, 0) / 1e6;

function main() {
  const app = process.argv[2];
  if (!app) {
    console.error("쓰는 법: node scripts/ios-bundle.mjs <App.app 폴더>");
    process.exit(2);
  }
  const bundle = readBundle(app);
  const { info } = bundle;
  const icons = bundle.files.filter((file) => /^AppIcon.*\.png$/.test(file));
  console.log(`앱 이름: ${info.CFBundleDisplayName}`);
  console.log(`앱 식별자: ${info.CFBundleIdentifier}`);
  console.log(`버전: ${info.CFBundleShortVersionString} (빌드 번호 ${info.CFBundleVersion})`);
  console.log(`가장 낮은 iOS: ${info.MinimumOSVersion}`);
  console.log(`만든 도구: Xcode ${info.DTXcode} (${info.DTXcodeBuild}), ${info.DTSDKName}`);
  console.log(`형식: ${bundle.archs.join(", ")}`);
  console.log(`크기: ${megabytes(app).toFixed(1)}MB (압축하기 전)`);
  console.log(`아이콘 파일: ${icons.join(", ") || "따로 없음"}`);
  console.log(`시험할 때만 쓰는 기능 ${TEST_ONLY_NAMES.length}가지: ${bundle.testOnly.join(", ") || "들어 있지 않음"}`);

  const problems = bundleProblems(bundle, { appId: config.appId, appName: config.appName });
  if (problems.length === 0) {
    console.log("앱스토어에 올리기 전에 보는 항목에서 문제를 찾지 못했습니다. 서명과 Apple의 심사는 여기서 보지 않습니다.");
    return;
  }
  console.log(`문제 ${problems.length}가지:`);
  for (const problem of problems) console.log(`- ${problem}`);
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
