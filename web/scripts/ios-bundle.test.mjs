import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import config from "../capacitor.config.ts";
import { bundleProblems, TEST_ONLY_NAMES } from "./ios-bundle.mjs";

const want = { appId: config.appId, appName: config.appName };

// Xcode가 실제 아이폰용으로 만든 앱에서 읽은 것과 같은 모양.
const built = () => ({
  info: {
    CFBundleIdentifier: config.appId,
    CFBundleDisplayName: config.appName,
    CFBundleShortVersionString: "1.0",
    CFBundleVersion: "1",
    CFBundleIcons: { CFBundlePrimaryIcon: { CFBundleIconFiles: ["AppIcon60x60"], CFBundleIconName: "AppIcon" } },
    CFBundleSupportedPlatforms: ["iPhoneOS"],
    DTPlatformName: "iphoneos",
    MinimumOSVersion: "16.0",
    UIDeviceFamily: [1],
    UILaunchStoryboardName: "LaunchScreen",
    UISupportedInterfaceOrientations: ["UIInterfaceOrientationPortrait"],
  },
  privacy: {
    NSPrivacyTracking: false,
    NSPrivacyAccessedAPITypes: [
      { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["CA92.1"] },
    ],
  },
  files: ["App", "Assets.car", "Info.plist", "PrivacyInfo.xcprivacy", "public/index.html"],
  archs: ["arm64"],
  testOnly: [],
});

// 한 곳만 바꾼 앱에서 찾은 문제.
const problemsWhen = (change) => {
  const bundle = built();
  change(bundle);
  return bundleProblems(bundle, want);
};

test("앱스토어에 올릴 수 있는 모양이면 문제를 찾지 않는다", () => {
  assert.deepEqual(bundleProblems(built(), want), []);
});

test("앱 식별자가 설정과 다르면 알린다", () => {
  const problems = problemsWhen((b) => (b.info.CFBundleIdentifier = "com.example.other"));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /앱 식별자.*com\.example\.other/);
});

test("앱 이름이 설정과 다르면 알린다", () => {
  const problems = problemsWhen((b) => (b.info.CFBundleDisplayName = "App"));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /앱 이름/);
});

test("버전이 숫자를 점으로 이은 세 마디까지가 아니면 알린다", () => {
  for (const version of ["1.0.0.1", "1.0-beta", "", undefined]) {
    const problems = problemsWhen((b) => (b.info.CFBundleShortVersionString = version));
    assert.equal(problems.length, 1, String(version));
    assert.match(problems[0], /버전/);
  }
  for (const version of ["1", "1.0", "1.2.3", "2027.1.15"]) {
    assert.deepEqual(problemsWhen((b) => (b.info.CFBundleShortVersionString = version)), [], version);
  }
});

test("빌드 번호가 숫자를 점으로 이은 세 마디까지가 아니면 알린다", () => {
  const problems = problemsWhen((b) => (b.info.CFBundleVersion = "build-7"));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /빌드 번호/);
});

test("아이콘 이름이 앱 정보에 없으면 알린다", () => {
  const problems = problemsWhen((b) => delete b.info.CFBundleIcons);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /아이콘/);
});

test("아이콘 묶음 파일이 앱에 없으면 알린다", () => {
  const problems = problemsWhen((b) => (b.files = b.files.filter((file) => file !== "Assets.car")));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /아이콘/);
});

test("아이패드용으로도 만들어졌으면 알린다", () => {
  const problems = problemsWhen((b) => (b.info.UIDeviceFamily = [1, 2]));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /아이폰 전용/);
});

test("세로 말고 다른 방향이 켜져 있으면 알린다", () => {
  const problems = problemsWhen((b) => b.info.UISupportedInterfaceOrientations.push("UIInterfaceOrientationLandscapeLeft"));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /세로/);
});

test("시작 화면이 없으면 알린다", () => {
  const problems = problemsWhen((b) => delete b.info.UILaunchStoryboardName);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /시작 화면/);
});

test("가상 아이폰용으로 만든 것이면 알린다", () => {
  const problems = problemsWhen((b) => {
    b.info.DTPlatformName = "iphonesimulator";
    b.info.CFBundleSupportedPlatforms = ["iPhoneSimulator"];
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /가상 아이폰/);
});

test("아이폰이 쓰는 형식(arm64) 말고 다른 것이 들어 있으면 알린다", () => {
  for (const archs of [["arm64", "x86_64"], ["x86_64"], []]) {
    const problems = problemsWhen((b) => (b.archs = archs));
    assert.equal(problems.length, 1, archs.join(","));
    assert.match(problems[0], /arm64/);
  }
});

test("개인정보 표시 파일이 앱에 없으면 알린다", () => {
  const problems = problemsWhen((b) => (b.privacy = null));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /개인정보 표시/);
});

test("아이폰 보관함을 쓰는 까닭이 개인정보 표시에 없으면 알린다", () => {
  for (const types of [[], [{ NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: [] }]]) {
    const problems = problemsWhen((b) => (b.privacy.NSPrivacyAccessedAPITypes = types));
    assert.equal(problems.length, 1);
    assert.match(problems[0], /보관함/);
  }
});

test("책과 화면 파일이 앱에 들어가지 않았으면 알린다", () => {
  const problems = problemsWhen((b) => (b.files = b.files.filter((file) => file !== "public/index.html")));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /화면 파일/);
});

test("문제가 여럿이면 모두 알린다", () => {
  const problems = problemsWhen((b) => {
    b.info.UIDeviceFamily = [1, 2];
    b.archs = ["x86_64"];
    b.privacy = null;
  });
  assert.equal(problems.length, 3);
});

test("시험할 때만 쓰는 기능이 올릴 앱에 들어 있으면 알린다", () => {
  const problems = problemsWhen((b) => (b.testOnly = ["_killWebContentProcess", "_computedUnobscuredSafeAreaInset"]));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /시험할 때만.*_killWebContentProcess, _computedUnobscuredSafeAreaInset/);
});

// 앱 코드가 이름으로 불러 쓰는 기능은 Apple이 밖에 내놓지 않은 것이다. 시험용 코드에서만 쓰고,
// 올릴 앱에 섞여 들어가지 않았는지 이름으로 찾아본다. 그러려면 쓰는 이름이 모두 찾는 목록에 있어야 한다.
test("앱 코드가 이름으로 불러 쓰는 기능은 모두 찾는 목록에 있다", () => {
  const folder = new URL("../ios/App/App/", import.meta.url);
  const called = readdirSync(folder)
    .filter((file) => file.endsWith(".swift"))
    .flatMap((file) => [...readFileSync(new URL(file, folder), "utf8").matchAll(/NSSelectorFromString\(([^)]*)\)/g)])
    .map((match) => match[1]);
  assert.ok(called.length > 0, "이름으로 불러 쓰는 곳을 찾지 못했습니다. 찾는 방법을 고쳐야 합니다.");
  for (const argument of called) {
    const name = argument.match(/^"([^"\\]+)"$/)?.[1];
    assert.ok(name, `이름을 글자 그대로 적어야 찾을 수 있습니다: ${argument}`);
    assert.ok(TEST_ONLY_NAMES.includes(name), `찾는 목록(ios-bundle.mjs의 TEST_ONLY_NAMES)에 없습니다: ${name}`);
    // 15바이트까지의 글자는 앱 파일 안에 글자 모양으로 남지 않아 찾을 수 없다.
    assert.ok(name.length > 15, `이름이 짧아 앱 파일에서 찾을 수 없습니다: ${name}`);
  }
});
