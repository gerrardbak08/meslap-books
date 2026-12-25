#!/bin/bash
# 가상 아이폰에서 앱을 만들어 실행하고 화면을 찍는다. 맥에서만 된다.
# 쓰는 법: npm run build:app && npx cap sync ios && bash scripts/ios-screens.sh <화면을 둘 폴더>
set -euo pipefail

OUT=${1:?화면을 둘 폴더를 적어 주세요}
BUNDLE_ID=com.meslap.books
WEB=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)

# 가장 새 iOS에서 가장 새 "iPhone ○○ Pro"를 고른다.
# 앱스토어가 꼭 받는 화면 크기(다이내믹 아일랜드가 있는 중간 크기, 1206×2622)가 이 기기에서 나온다.
BEST='
  const best = (list) =>
    list
      .filter((x) => /^iPhone \d+ Pro$/.test(x.name))
      .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))[0] ??
    list.find((x) => x.name.startsWith("iPhone"));
  const newest = (a, b) => b.localeCompare(a, undefined, { numeric: true });
  // 기기 하나만을 위한 iOS(예: iOS-27-2-iPhone19-4, 화면이 둘인 접는 아이폰)는 고르지 않는다.
  const plain = (id) => /SimRuntime\.iOS-\d+(-\d+)*$/.test(id);
  const input = JSON.parse(require("fs").readFileSync(0, "utf8"));
'

pick_device() {
  xcrun simctl list -j devices available | node -e "$BEST"'
    const runtime = Object.keys(input.devices)
      .filter((id) => plain(id) && best(input.devices[id]))
      .sort(newest)[0];
    const pick = runtime && best(input.devices[runtime]);
    if (pick) console.log(`${pick.udid} ${pick.name} / ${runtime.split(".").pop()}`);
  '
}

# 가장 새 iOS와, 거기에서 쓸 수 있는 기기 종류의 이름표를 준다.
pick_runtime() {
  xcrun simctl list -j runtimes available | node -e "$BEST"'
    const ios = input.runtimes
      .filter((r) => plain(r.identifier))
      .sort((a, b) => newest(a.identifier, b.identifier))[0];
    const type = ios && best(ios.supportedDeviceTypes ?? []);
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
# 앱스토어에 올릴 때 Apple이 읽는 개인정보 표시 파일이 앱 안에 들어갔는지 본다.
plutil -lint "$APP/PrivacyInfo.xcprivacy"

# 3. 기기를 켜고 앱을 깐다. 맨 위 시계와 배터리는 늘 같은 모습으로 맞춘다.
xcrun simctl boot "$UDID" 2> /dev/null || true
xcrun simctl bootstatus "$UDID" -b > /dev/null
xcrun simctl status_bar "$UDID" override --time "9:41" --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100 || true
xcrun simctl install "$UDID" "$APP"

# 이름과 주소를 받아, 그 화면에서 앱을 열고 찍는다. 주소가 없으면 첫 화면이다.
# THEME을 주면 앱에서 그 화면 색(light, paper, dark, system)을 고른 것으로 연다. 고른 색은 다음에 열 때도 남는다.
shot() {
  local name=$1 path=${2:-}
  local args=(-AppleLanguages "(ko)" -AppleLocale ko_KR)
  if [ -n "$path" ]; then args+=(-StartPath "$path"); fi
  if [ -n "${THEME:-}" ]; then args+=(-StartTheme "$THEME"); fi
  xcrun simctl launch --terminate-running-process --stdout="$OUT/app-$name.log.txt" --stderr="$OUT/app-$name.err.txt" \
    "$UDID" "$BUNDLE_ID" "${args[@]}" > /dev/null
  sleep "${WAIT:-12}"
  xcrun simctl io "$UDID" screenshot --type=png "$OUT/$name.png"
}

FIRST=$(node -e 'console.log(require(process.argv[1]).chapters[0].articles[0].id)' "$WEB/content/books/prayer.json")

xcrun simctl ui "$UDID" appearance light
# 기기를 켠 직후에는 아이폰의 안내 알림이 화면 위를 가릴 때가 있다. 처음에 오래 기다리고,
# 한 번만 나오는 화면(처음 읽을 때 펼쳐지는 메뉴)은 뒤쪽에서 찍는다.
WAIT=75 shot 01-shelf
shot 02-book /books/prayer
WAIT=18 shot 05-search "/search?q=%EC%84%B1%EB%A0%B9%EC%B6%A9%EB%A7%8C"
shot 06-records /records
shot 07-settings /settings
shot 14-about /settings/about
shot 15-policy /settings/policy
shot 08-missing /books/none
shot 03-reader-first "/books/prayer/$FIRST"
shot 04-reader "/books/prayer/$FIRST"
# 기기 설정과 앱에서 고른 화면 색이 다를 때도 맨 위 시계 글자가 바탕과 구별되어야 한다.
THEME=dark shot 12-dark-on-light-phone "/books/prayer/$FIRST"

# 기록 보관 확인. 지금 기기는 밝은 모양이고, 앱에서는 어두운 색을 골라 두었다.
# 아이폰이 저장 공간을 정리한 것처럼 화면 쪽 저장소를 지우고 다시 연다.
# 아이폰 보관함에서 되살리면 어두운 화면이, 되살리지 못하면 기기 모양을 따라 밝은 화면이 찍힌다.
xcrun simctl terminate "$UDID" "$BUNDLE_ID"
sleep 3
DATA=$(xcrun simctl get_app_container "$UDID" "$BUNDLE_ID" data)
{
  echo "아이폰 보관함에 적힌 기록:"
  plutil -p "$DATA/Library/Preferences/$BUNDLE_ID.plist" | grep "CapacitorStorage" | cut -c 1-200
  echo "지운 화면 쪽 저장소:"
  find "$DATA/Library/WebKit" -iname "*localstorage*" | sed "s|^$DATA/||"
} > "$OUT/keep.txt" 2>&1 || true
if [ -n "$DATA" ] && [ -d "$DATA/Library/WebKit" ]; then
  rm -rf "$DATA/Library/WebKit"
else
  echo "화면 쪽 저장소 폴더가 없어 지우지 못했습니다. 16번 화면은 보관 확인이 되지 못합니다." | tee -a "$OUT/keep.txt"
fi
shot 16-kept-after-wipe
xcrun simctl ui "$UDID" appearance dark
THEME=paper shot 13-paper-on-dark-phone "/books/prayer/$FIRST"
THEME=system shot 09-shelf-dark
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
