#!/bin/bash
# 가상 아이폰에서 앱을 만들어 실행하고 화면을 찍는다. 맥에서만 된다.
# 쓰는 법: npm run build:app && npx cap sync ios && bash scripts/ios-screens.sh <화면을 둘 폴더>
set -euo pipefail

OUT=${1:?화면을 둘 폴더를 적어 주세요}
BUNDLE_ID=com.meslap.books
WEB=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)

# 가장 새 iOS에서 화면이 가장 큰 아이폰을 고른다. 앱스토어에 올리는 화면 크기가 이 기기에서 나온다.
pick_device() {
  xcrun simctl list -j devices available | node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const phones = Object.entries(devices)
      .filter(([runtime]) => runtime.includes("SimRuntime.iOS-"))
      .flatMap(([runtime, list]) => list.filter((d) => d.name.startsWith("iPhone")).map((d) => ({ ...d, runtime })))
      .sort((a, b) => b.runtime.localeCompare(a.runtime, undefined, { numeric: true }));
    const pick = phones.find((d) => d.name.includes("Pro Max")) ?? phones[0];
    if (pick) console.log(`${pick.udid} ${pick.name} / ${pick.runtime.split(".").pop()}`);
  '
}

# 가장 새 iOS와, 거기에서 쓸 수 있는 가장 큰 아이폰의 이름표를 준다.
pick_runtime() {
  xcrun simctl list -j runtimes available | node -e '
    const { runtimes } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const ios = runtimes
      .filter((r) => r.identifier.includes("SimRuntime.iOS-"))
      .sort((a, b) => b.identifier.localeCompare(a.identifier, undefined, { numeric: true }))[0];
    const phones = (ios?.supportedDeviceTypes ?? []).filter((t) => t.name.startsWith("iPhone"));
    const type = phones.findLast((t) => t.name.includes("Pro Max")) ?? phones.at(-1);
    if (type) console.log(`${type.identifier} ${ios.identifier}`);
  '
}

# 1. 기기를 고른다. 없으면 만들고, iOS가 없으면 내려받는다.
PICK=$(pick_device)
if [ -z "$PICK" ]; then
  echo "가상 아이폰이 없어 새로 만듭니다."
  NEW=$(pick_runtime)
  if [ -z "$NEW" ]; then
    xcodebuild -downloadPlatform iOS
    NEW=$(pick_runtime)
  fi
  if [ -z "$NEW" ]; then
    echo "쓸 수 있는 iOS가 없습니다." >&2
    xcrun simctl list runtimes >&2
    exit 1
  fi
  # 기기 종류와 iOS, 두 낱말로 나뉘어 들어가야 한다.
  # shellcheck disable=SC2086
  xcrun simctl create "MeslapBooks" $NEW
  PICK=$(pick_device)
fi
UDID=${PICK%% *}
DEVICE=${PICK#* }
echo "기기: $DEVICE"

# 2. 앱을 만든다.
echo "앱을 만듭니다."
if ! (cd "$WEB/ios/App" && xcodebuild -project App.xcodeproj -scheme App -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$OUT/build" build) > "$OUT/build.log.txt" 2>&1; then
  grep -E "error:|BUILD FAILED|fatal" "$OUT/build.log.txt" | head -n 40 || true
  tail -n 40 "$OUT/build.log.txt"
  exit 1
fi
APP="$OUT/build/Build/Products/Debug-iphonesimulator/App.app"

# 3. 기기를 켜고 앱을 깐다. 맨 위 시계와 배터리는 늘 같은 모습으로 맞춘다.
xcrun simctl boot "$UDID" 2> /dev/null || true
xcrun simctl bootstatus "$UDID" -b > /dev/null
xcrun simctl status_bar "$UDID" override --time "9:41" --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
xcrun simctl install "$UDID" "$APP"

# 이름과 주소를 받아, 그 화면에서 앱을 열고 찍는다. 주소가 없으면 첫 화면이다.
shot() {
  local name=$1 path=${2:-}
  local args=(-AppleLanguages "(ko)" -AppleLocale ko_KR)
  if [ -n "$path" ]; then args+=(-StartPath "$path"); fi
  xcrun simctl launch --terminate-running-process --stdout="$OUT/app-$name.log.txt" --stderr="$OUT/app-$name.err.txt" \
    "$UDID" "$BUNDLE_ID" "${args[@]}" > /dev/null
  sleep "${WAIT:-12}"
  xcrun simctl io "$UDID" screenshot --type=png "$OUT/$name.png"
}

FIRST=$(node -e 'console.log(require(process.argv[1]).chapters[0].articles[0].id)' "$WEB/content/books/prayer.json")

xcrun simctl ui "$UDID" appearance light
WAIT=30 shot 01-shelf
shot 02-book /books/prayer
shot 03-reader-first "/books/prayer/$FIRST"
shot 04-reader "/books/prayer/$FIRST"
WAIT=18 shot 05-search "/search?q=%EC%84%B1%EB%A0%B9%EC%B6%A9%EB%A7%8C"
shot 06-records /records
shot 07-settings /settings
shot 08-missing /books/none
xcrun simctl ui "$UDID" appearance dark
shot 09-shelf-dark
shot 10-reader-dark "/books/prayer/$FIRST"
xcrun simctl terminate "$UDID" "$BUNDLE_ID" || true
sleep 3
xcrun simctl io "$UDID" screenshot --type=png "$OUT/11-home.png"

{
  echo "기기: $DEVICE"
  xcodebuild -version | tr '\n' ' '
  echo
  for image in "$OUT"/*.png; do
    echo "$(basename "$image") $(sips -g pixelWidth -g pixelHeight "$image" | awk '/pixel/ { printf "%s ", $2 }')"
  done
} > "$OUT/summary.txt"
cat "$OUT/summary.txt"
