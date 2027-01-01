#!/bin/bash
# 가상 아이폰에서 앱을 만들어 실행하고 화면을 찍는다. 맥에서만 된다.
# 쓰는 법: npm run build:app && npx cap sync ios && bash scripts/ios-screens.sh <화면을 둘 폴더>
set -euo pipefail

OUT=${1:?화면을 둘 폴더를 적어 주세요}
BUNDLE_ID=com.meslap.books
# 느린 맥에서는 화면이 뜨기를 더 오래 기다린다. PACE=2면 두 배로 기다린다 (.github/workflows/ios.yml이 인텔 맥에서 준다).
PACE=${PACE:-1}
# 초를 받아 PACE만큼 늘린 값을 준다.
paced() {
  awk "BEGIN { print $1 * $PACE }"
}
# 화면이 다 그려지기를 기다려 주는 시간(초). 앱을 연 때부터 센다. 느린 맥에서도 늘리지 않는다.
# 끝내 그려지지 않는 화면 하나가 시험 전체를 오래 붙잡지 않게 150초에서 그친다.
READY_LIMIT=${READY_LIMIT:-150}
# 원인을 찾을 때 쓴 실험(맨 아래)은 EXPERIMENT=1로 부를 때만 한다. 평소에는 화면만 찍는다.
EXPERIMENT=${EXPERIMENT:-0}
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
STARTED=$(date "+%Y-%m-%d %H:%M:%S")
mkdir -p "$OUT/samples"
: > "$OUT/insets.txt"

# 지금 시각과 함께 한 줄을 남긴다. 가상 아이폰이 몇 분씩 멈칫하는 때가 있어(애플 실리콘 맥에서 2분에서 3분),
# 어느 단계가 오래 걸렸는지 뒤에 볼 수 있게 하려는 것이다.
mark() {
  echo "$(date "+%H:%M:%S") $1"
}

# 앱을 연다. 첫 낱말은 앱 기록을 둘 파일 이름(확장자 없이)이고, 나머지는 앱에 넘기는 실행 인자다.
# 실행 인자의 뜻은 ios/App/App/CapacitorView.swift에 있다. 연 때(스크립트가 시작한 뒤 몇 초인지)를 OPENED에 적어 둔다.
OPENED=0
open_app() {
  local log=$1
  shift
  xcrun simctl launch --terminate-running-process --stdout="$log.log.txt" --stderr="$log.err.txt" \
    "$UDID" "$BUNDLE_ID" -AppleLanguages "(ko)" -AppleLocale ko_KR -InsetProbe 1 "$@" > /dev/null
  OPENED=$SECONDS
}

# 앱 기록으로 보아 화면이 다 그려졌으면 참이다. 둘째 낱말은 앱에 시킨 일(-StartAction)이고, 시킨 일이 없으면 비운다.
# 가리는 규칙은 scripts/ios-insets.mjs에 있다. 앱이 상태를 기록하는 실행(-InsetLog 1)에서만 가릴 수 있다.
drawn() {
  node "$WEB/scripts/ios-insets.mjs" --drawn "$1" "${2:-}"
}

# 화면이 다 그려질 때까지 기다린다. 이름, 앱 기록, 먼저 기다릴 시간(초), 앱에 시킨 일을 받는다.
# 정해 둔 시간을 먼저 기다린다. 그때 다 그려져 있으면(보통 그렇다) 바로 돌아온다.
# 덜 그려졌으면 1초마다 다시 보고, 다 그려지면 화면이 자리를 잡게 4초(느린 맥에서는 더) 더 둔다.
# 앱을 연 지 READY_LIMIT초가 되어도 덜 그려졌으면 알리고 돌아온다. 그때 물으면 판정은 모름이 된다.
# 느린 맥에서는 앱이 뜨는 데만 20초가 넘게 걸릴 때가 있다. 정해 둔 시간만 기다리면 빈 화면을 찍고 묻게 된다.
wait_drawn() {
  local name=$1 log=$2 wait=$3 action=${4:-}
  local ends=$((OPENED + READY_LIMIT))
  sleep "$wait"
  if drawn "$log" "$action"; then return 0; fi
  while [ "$SECONDS" -lt "$ends" ]; do
    sleep 1
    if drawn "$log" "$action"; then
      sleep "$(paced 4)"
      # 그 사이에 앱이 화면을 다시 불러오기 시작했으면 더 기다린다.
      if drawn "$log" "$action"; then return 0; fi
    fi
  done
  echo "$name: 앱을 연 지 ${READY_LIMIT}초가 지나도 화면이 다 그려지지 않음"
}

# 앱 기록에서 "INSETS 낱말" 뒤에 적힌 것 가운데 마지막 것을 준다.
noted() {
  { grep -a "INSETS $2 " "$1" 2> /dev/null || true; } | tail -n 1 | sed "s/^.*INSETS $2 //"
}

# 앱 기록에 "INSETS probe" 줄이 몇 개인지 센다.
answers() {
  { grep -a "INSETS probe " "$1" 2> /dev/null || true; } | wc -l | tr -d " "
}

# 화면이 실제로 쓰는 여백(시계와 홈 막대를 피하는 안전 영역)을 앱에 묻고 판정을 한 줄로 준다.
# 앱이 알려 준 자리에 표시 파일을 두면 앱이 화면 쪽에서 값을 재어 기록에 적는다. 판정은 scripts/ios-insets.mjs가 한다.
# 판정의 첫 낱말은 ok(맞음), shifted(밀림), unknown(모름) 가운데 하나다. 12초 안에 새 답이 없으면 모름이다.
ask_insets() {
  local log=$1 flag="" before="" try
  for try in $(seq 1 60); do
    if [ -z "$flag" ]; then
      flag=$(noted "$log" flag)
      if [ -n "$flag" ]; then
        before=$(answers "$log")
        { : > "$flag"; } 2> /dev/null || true
      fi
    elif [ "$(answers "$log")" -gt "$before" ]; then
      node "$WEB/scripts/ios-insets.mjs" "$log"
      return 0
    fi
    sleep 0.2
  done
  if [ -z "$flag" ]; then
    echo "unknown 모름 (앱이 물을 자리를 알려 주지 않음)"
  else
    echo "unknown 모름 (앱이 12초 안에 답하지 않음)"
  fi
}

# 화면이 밀렸을 때 더 알아본다. 5초 뒤에도 그대로인지, 앱이 여백을 화면 쪽에 다시 보내게 하면 고쳐지는지 본다.
# 다시 보내게 하는 방법은 둘이고(forced, toggle), 둘 다 따로 볼 수 있게 번갈아 먼저 쓴다. 뜻은 CapacitorView.swift에 있다.
# 앱이 답하지 않은 때(모름)에도 부른다. 그때는 5초 뒤에 한 번 더 묻기만 한다.
CLOSER=0
look_closer() {
  local name=$1 log=$2 flag kind kinds verdict
  sleep 5
  verdict=$(ask_insets "$log")
  echo "$name+5s $verdict" | tee -a "$OUT/insets.txt"
  # 밀린 채로 있을 때만 더 본다. 기다리기만 해도 맞게 되었거나 앱이 답하지 않으면 여기서 그친다.
  case "$verdict" in shifted*) ;; *) return 0 ;; esac
  flag=$(noted "$log" flag)
  if [ -z "$flag" ]; then return 0; fi
  CLOSER=$((CLOSER + 1))
  if [ $((CLOSER % 2)) -eq 1 ]; then kinds="forced toggle"; else kinds="toggle forced"; fi
  for kind in $kinds; do
    printf "%s" "$kind" > "$(dirname "$flag")/inset-nudge"
    sleep 2
    verdict=$(ask_insets "$log")
    echo "$name+$kind $verdict" | tee -a "$OUT/insets.txt"
    case "$verdict" in ok*) break ;; esac
  done
}

# 이름과 주소를 받아, 그 화면에서 앱을 열고 찍는다. 주소가 없으면 첫 화면이다.
# 앱은 첫 화면을 거치지 않고 그 화면에서 바로 열린다. 첫 화면을 연 뒤에 한 번 더 불러오면 화면이 밀릴 수 있다(CapacitorView.swift).
# THEME을 주면 앱에서 그 화면 색(light, paper, dark, system)을 고른 것으로 연다. 고른 색은 다음에 열 때도 남는다.
# WAIT초(주지 않으면 12초)를 기다리고, 그때까지 화면이 덜 그려졌으면 다 그려질 때까지 더 기다린 뒤에 찍는다.
# 찍은 뒤에는 화면이 밀리지 않았는지 앱에 물어 insets.txt에 적는다.
shot() {
  local name=$1 path=${2:-} verdict
  local args=(-InsetLog 1)
  if [ -n "$path" ]; then args+=(-StartPath "$path"); fi
  if [ -n "${THEME:-}" ]; then args+=(-StartTheme "$THEME"); fi
  mark "$name 열기"
  open_app "$OUT/app-$name" "${args[@]}"
  mark "$name 열림"
  wait_drawn "$name" "$OUT/app-$name.err.txt" "$(paced "${WAIT:-12}")"
  mark "$name 기다림 끝"
  xcrun simctl io "$UDID" screenshot --type=png "$OUT/$name.png"
  mark "$name 찍음"
  verdict=$(ask_insets "$OUT/app-$name.err.txt")
  echo "$name $verdict" | tee -a "$OUT/insets.txt"
  mark "$name 물음 끝"
  case "$verdict" in ok*) ;; *) look_closer "$name" "$OUT/app-$name.err.txt" ;; esac
}

# 화면은 찍지 않고 열기만 해서 여백을 묻는다. 같은 일을 여러 번 되풀이해 얼마나 자주 밀리는지 세려는 것이다.
# 이름, 기다릴 시간, 앱에 넘길 실행 인자를 받는다. 밀린 때만 화면을 찍어 둔다.
sample() {
  local name=$1 wait=$2 verdict arg before="" logged="" action=""
  shift 2
  # 앱이 상태를 기록하는지(-InsetLog 1)와 앱에 시킨 일(-StartAction)을 실행 인자에서 읽는다.
  for arg in "$@"; do
    case "$before" in
      -InsetLog) logged=$arg ;;
      -StartAction) action=$arg ;;
    esac
    before=$arg
  done
  open_app "$OUT/samples/$name" "$@"
  if [ "$logged" = 1 ]; then
    wait_drawn "$name" "$OUT/samples/$name.err.txt" "$(paced "$wait")" "$action"
  else
    # 상태를 기록하지 않는 실행은 다 그려졌는지 알 길이 없어, 정해 둔 시간만 기다린다.
    sleep "$(paced "$wait")"
  fi
  verdict=$(ask_insets "$OUT/samples/$name.err.txt")
  echo "$name $verdict" | tee -a "$OUT/insets.txt"
  case "$verdict" in
    ok*) ;;
    *)
      xcrun simctl io "$UDID" screenshot --type=png "$OUT/sample-$name.png" || true
      look_closer "$name" "$OUT/samples/$name.err.txt"
      ;;
  esac
}

# 책, 부, 편의 차례로 글 번호를 찾는다. 부의 첫 글을 처음 열면 간지가 먼저 나오므로, 본문은 둘째 글로 찍는다.
article() { node -e 'console.log(require(process.argv[1]).chapters[process.argv[2] - 1].articles[process.argv[3] - 1].id)' "$WEB/content/books/$1.json" "$2" "$3"; }
FIRST=$(article prayer 1 2)
OPENER=$(article doctrine-salvation 7 1)
SALVATION=$(article doctrine-salvation 4 3)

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
THEME=light shot 17-part-opener "/books/doctrine-salvation/$OPENER"
shot 18-salvation "/books/doctrine-salvation/$SALVATION"
shot 19-salvation-book /books/doctrine-salvation
THEME=dark shot 20-part-opener-dark "/books/doctrine-salvation/$OPENER"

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

# 화면을 여는 방법을 고친 것이 맞는지 보는 실험. EXPERIMENT=1로 부를 때만 한다. 세 가지 경우를 섞어 가며 되풀이한다.
# 2026-12-25에 두 맥에서 돌려 확인을 마쳤다(iOS 27.2에서 direct는 30번 모두 맞고 again은 6번 가운데 5번 밀림).
# 화면 엔진이나 앱 틀(Capacitor)을 올린 뒤 화면이 다시 밀리면 이 실험으로 견주어 본다.
#   direct: 지금 방법. 첫 화면을 거치지 않고 찍을 화면에서 바로 연다. 위에서 화면을 찍을 때 쓰는 방법이다.
#   again:  예전 방법. 첫 화면을 연 뒤 조금 기다렸다가 찍을 화면을 한 번 더 불러온다.
#           이 방법에서는 밀리는 것이 다시 나와야 한다. 나오지 않으면 재는 방법부터 의심한다.
#   back:   글을 읽던 화면에서 화면을 그리는 프로세스를 죽인다. 아이폰이 메모리를 거둬 갔다가 앱으로 돌아올 때와 같고,
#           앱이 읽던 화면을 스스로 다시 불러와야 한다. 글이 다 그려진 뒤에 죽이려고 4초(느린 맥에서는 더) 기다린다.
#   directq, backq: 각각 direct, back과 같되 앱이 여백 값을 기록하지 않는다. 기록하는 일이 결과를 바꾸는지 견주려는 것이다.
# 실험은 이 스크립트가 시작한 지 38분이 되면 그친다. 시험 실행 전체가 90분을 넘기면 GitHub이 통째로 취소해,
# 뒤에 오는 "실제 아이폰용으로 만들어 보기"와 지금까지 모은 결과까지 잃기 때문이다.
EXPERIMENT_ENDS=${EXPERIMENT_ENDS:-2280}
EXPERIMENT_NOTE=""
# 시간이 다 되었으면 그친 까닭을 적어 두고 참을 준다.
late() {
  if [ "$SECONDS" -lt "$EXPERIMENT_ENDS" ]; then return 1; fi
  EXPERIMENT_NOTE="실험: 시간이 모자라 ${SECONDS}초에서 그침 (${round}번째 바퀴)"
}
if [ "$EXPERIMENT" != 1 ]; then
  :
elif ! grep -qE "^[0-9][0-9]-[^ +]+ (ok|shifted)( |$)" "$OUT/insets.txt"; then
  # 앱에 묻는 길이 막혔으면 되풀이해 열어 보아도 알 수 있는 것이 없다.
  EXPERIMENT_NOTE="실험: 화면을 찍는 동안 앱이 한 번도 답하지 않아 하지 않음"
else
  for round in 1 2 3; do
    for n in 1 2 3 4 5; do
      if late; then break 2; fi
      sample "direct-r$round-$n" 5 -InsetLog 1 -StartPath /records
      sample "directq-r$round-$n" 5 -StartPath /records
    done
    for delay in 0.8 1.1; do
      if late; then break 2; fi
      sample "again-$delay-r$round" "$(awk "BEGIN { print $delay + 5 }")" -InsetLog 1 -StartAction again -StartPath /records -StartDelay "$delay"
    done
    if late; then break; fi
    sample "back-r$round" 10 -InsetLog 1 -StartPath "/books/prayer/$FIRST" -StartAction kill -StartDelay "$(paced 4)"
    sample "backq-r$round" 10 -StartPath "/books/prayer/$FIRST" -StartAction kill -StartDelay "$(paced 4)"
  done
fi
if [ -n "$EXPERIMENT_NOTE" ]; then echo "$EXPERIMENT_NOTE"; fi

xcrun simctl terminate "$UDID" "$BUNDLE_ID" || true
sleep 3
xcrun simctl io "$UDID" screenshot --type=png "$OUT/11-home.png"

# 실험에서 앱이 남긴 기록을 한 파일로 모은다.
for log in "$OUT"/app-*.err.txt "$OUT"/samples/*.err.txt; do
  if [ -f "$log" ]; then
    echo "=== $(basename "$log" .err.txt)"
    cat "$log"
  fi
done > "$OUT/insets-log.txt"

# 실험할 때는 화면 엔진(WebKit)이 스스로 남긴 기록 가운데 화면 위치와 화면 옮기기에 관한 것도, 앱의 INSETS 줄과 함께 시간 순서로 모은다.
# 오래 걸리면 4분에서 그만둔다. 모으지 못해도 시험은 이어 간다. 모으다 난 오류는 webkit-log-errors.txt에 남는다.
# Xcode 27.1의 가상 아이폰에서는 줄마다 내용 대신 "compose failure"만 나와 읽을 수 없고, Xcode 26.6에서는 읽힌다.
if [ "$EXPERIMENT" = 1 ]; then
  perl -e 'alarm shift; exec @ARGV' 240 xcrun simctl spawn "$UDID" log show --start "$STARTED" --style compact --predicate \
    '(subsystem == "com.apple.WebKit" AND (category == "ViewState" OR category == "ViewportSizing" OR category == "Resize" OR (process == "App" AND (category == "Loading" OR category == "Process")))) OR (process == "App" AND eventMessage CONTAINS "INSETS")' \
    > "$OUT/samples/webkit.txt" 2> "$OUT/webkit-log-errors.txt" || true
  tail -c 60000000 "$OUT/samples/webkit.txt" > "$OUT/webkit-log.txt" || true
fi

{
  echo "기기: $DEVICE"
  xcodebuild -version | tr '\n' ' '
  echo
  for image in "$OUT"/*.png; do
    echo "$(basename "$image") $(sips -g pixelWidth -g pixelHeight "$image" | awk '/pixel/ { printf "%s ", $2 }')"
  done
  if [ -n "$EXPERIMENT_NOTE" ]; then echo "$EXPERIMENT_NOTE"; fi
  echo "여백 판정 (경우, 판정, 횟수):"
  awk '{
    split($1, part, "+")
    kind = part[1]
    if (kind ~ /^[0-9][0-9]-/) kind = "화면"
    else if (kind ~ /^again-/) sub(/-r[0-9]+$/, "", kind)
    else sub(/-.*$/, "", kind)
    if (part[2] != "") kind = kind "+" part[2]
    count[kind " " $2]++
  } END { for (key in count) print " ", key, count[key] }' "$OUT/insets.txt" | sort
} > "$OUT/summary.txt"
cat "$OUT/summary.txt"

# 찍어 둔 화면 가운데 여백을 쓰지 못한 것이 있으면 알린다. 그런 화면은 맨 위가 시계 밑으로 들어가 있어 쓸 수 없다.
# 여기서는 알리기만 한다. 통과 여부는 시험 실행(.github/workflows/ios.yml)의 마지막 단계가 같은 명령으로 가린다.
# 여기서 멈추면 그 뒤의 "실제 아이폰용으로 만들어 보기"를 건너뛰게 되어서다.
node "$WEB/scripts/ios-insets.mjs" --check "$OUT/insets.txt" || true
