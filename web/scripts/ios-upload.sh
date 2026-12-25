#!/bin/bash
# 아이폰 앱을 Apple에 올린다. 맥에서만 된다. GitHub의 "아이폰 앱 올리기"(.github/workflows/ios-upload.yml)가 부른다.
# 무엇을 할지는 ACTION으로 받는다 (.github/ios-upload.txt에 적는 값):
#   rehearse  Apple에는 아무것도 보내지 않고, 올릴 때와 같은 모양으로 앱을 만들어 보기만 한다
#   sign      Apple에 앱 식별자를 등록하고 서명을 받아 본다. 올리지는 않는다
#   upload    서명해서 TestFlight(내부 시험용)로 올린다
# sign과 upload에는 Apple 키가 있어야 한다: ASC_KEY_ID(키 번호), ASC_ISSUER_ID(발급자 번호), ASC_KEY_P8(키 파일의 내용).
# 서명은 그 키로 Apple에 청해 받는다. 이 맥에 인증서를 두지 않는다.
#
# 이 저장소는 누구나 볼 수 있고 GitHub의 실행 기록도 그렇다. Xcode와 Apple이 쓴 글에는 계정 주인의 이름이 들어 있을 수 있다.
# 그래서 화면에는 이 스크립트가 직접 쓴 글만 내보낸다. Xcode와 Apple이 쓴 글은 따로 모았다가, 이름과 번호를 가린 사본만
# 결과 폴더에 둔다. 가리지 않은 기록과 키 파일은 끝날 때 지운다.
#
# 쓰는 법: npm run build:app && npx cap sync ios && ACTION=rehearse BUILD=1 bash scripts/ios-upload.sh <결과를 둘 폴더>
set -euo pipefail

OUT=${1:?결과를 둘 폴더를 적어 주세요}
ACTION=${ACTION:-}
BUILD=${BUILD:-}
case "$ACTION" in
  rehearse | sign | upload) ;;
  *)
    echo "무엇을 할지 ACTION에 rehearse, sign, upload 가운데 하나로 적어 주세요: $ACTION"
    exit 2
    ;;
esac
case "$BUILD" in
  "" | 0* | *[!0-9]*)
    echo "빌드 번호(BUILD)는 1 이상의 숫자여야 합니다: $BUILD"
    exit 2
    ;;
esac

WEB=$(cd "$(dirname "$0")/.." && pwd)
TOOL="$WEB/scripts/ios-upload.mjs"
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
# 가리지 않은 기록과 키 파일을 두는 곳.
PRIVATE=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/ios-upload.XXXXXX")
LOGS="$PRIVATE/logs"
mkdir "$LOGS"
export TEAM_FILE="$PRIVATE/team"

# 무슨 일이 있었든, 모아 둔 기록은 이름과 번호를 가려 결과 폴더에 남기고 나머지는 지운다.
finish() {
  code=$?
  trap - EXIT
  node "$TOOL" redact "$LOGS" "$OUT" || echo "기록의 사본을 남기지 못했습니다."
  rm -rf "$PRIVATE"
  exit "$code"
}
trap finish EXIT

# Xcode가 내보내며 남긴 요약과 자세한 기록을 모아 둔다. 자세한 기록이 있는 곳은 Xcode가 쓴 글($1)에 적혀 있다.
keep_export_files() {
  local file bundle
  for file in "$EXPORT"/*.plist "$EXPORT"/*.log; do
    if [ -f "$file" ]; then cp "$file" "$LOGS/export-$(basename "$file")"; fi
  done
  bundle=$(sed -n 's/.*Created bundle at path "\(.*\.xcdistributionlogs\)".*/\1/p' "$1" | head -n 1)
  for file in "$bundle"/IDEDistribution.standard.log "$bundle"/IDEDistribution.critical.log; do
    if [ -n "$bundle" ] && [ -f "$file" ]; then cp "$file" "$LOGS/export-$(basename "$file")"; fi
  done
}

# 이 맥의 Xcode가 무엇인지, 어떤 설정 항목을 아는지 적어 둔다.
xcodebuild -version > "$OUT/xcode.txt" 2>&1 || true
xcodebuild -help > "$OUT/xcodebuild-help.txt" 2>&1 || true

TEAM=0000000000 # 연습할 때 쓰는 가짜 팀 번호
KEY=
if [ "$ACTION" != rehearse ]; then
  missing=
  for name in ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8; do
    if [ -z "${!name:-}" ]; then missing="$missing $name"; fi
  done
  if [ -n "$missing" ]; then
    echo "GitHub에 넣어 둔 Apple 키가 없습니다:$missing"
    echo "저장소의 Settings > Secrets and variables > Actions에 이 이름으로 넣어야 합니다."
    exit 1
  fi
  # 붙여 넣다가 딸려 온 빈칸과 줄바꿈은 뗀다.
  ASC_KEY_ID=$(printf '%s' "$ASC_KEY_ID" | tr -d '[:space:]')
  ASC_ISSUER_ID=$(printf '%s' "$ASC_ISSUER_ID" | tr -d '[:space:]')
  export ASC_KEY_ID ASC_ISSUER_ID
  case "$ASC_KEY_ID" in "" | *[!A-Za-z0-9]*)
    echo "ASC_KEY_ID에 쓸 수 없는 글자가 있습니다. Apple이 보여 준 키 번호(Key ID)를 그대로 넣어야 합니다."
    exit 1
    ;;
  esac
  case "$ASC_ISSUER_ID" in "" | *[!A-Za-z0-9-]*)
    echo "ASC_ISSUER_ID에 쓸 수 없는 글자가 있습니다. Apple이 보여 준 발급자 번호(Issuer ID)를 그대로 넣어야 합니다."
    exit 1
    ;;
  esac
  KEY="$PRIVATE/AuthKey_$ASC_KEY_ID.p8"
  (umask 077 && node "$TOOL" key > "$KEY")

  echo "Apple에 묻습니다."
  ASC_KEY_FILE="$KEY" API_LOG="$LOGS/api.log" node "$TOOL" preflight
  TEAM=$(cat "$TEAM_FILE")
fi

# 내보낼 때 쓸 설정 파일. 앱을 만드는 데 시간이 걸리므로, 설정이 틀렸으면 만들기 전에 멈춘다.
OPTIONS="$PRIVATE/ExportOptions.plist"
node "$TOOL" options "$ACTION" "$TEAM" "$OPTIONS" "$OUT/xcodebuild-help.txt"
cp "$OPTIONS" "$LOGS/ExportOptions.plist"
if ! plutil -lint "$OPTIONS" > "$LOGS/plist-lint.log" 2>&1; then
  echo "내보낼 때 쓰는 설정 파일을 맥이 읽지 못합니다."
  exit 1
fi

echo "올릴 때와 같은 모양으로 앱을 만듭니다 (빌드 번호 $BUILD)."
MADE="$PRIVATE/made"
status=0
SIGN=adhoc TEAM="$TEAM" BUILD_NUMBER="$BUILD" bash "$WEB/scripts/ios-device-build.sh" "$MADE" > "$LOGS/archive-steps.log" 2>&1 || status=$?
if [ -f "$MADE/device-build.log.txt" ]; then cp "$MADE/device-build.log.txt" "$LOGS/archive.log"; fi
# 만든 앱을 살펴본 글(device.txt)은 우리가 쓴 것이라 그대로 보여 준다.
if [ -f "$MADE/device.txt" ]; then
  cp "$MADE/device.txt" "$MADE/device-info.txt" "$OUT/"
  cat "$MADE/device.txt"
fi
if [ "$status" -ne 0 ]; then
  echo "앱을 만들지 못했습니다. Xcode가 쓴 글은 이름과 번호를 가려 결과에 넣어 둡니다."
  exit 1
fi
if ! grep -q "(빌드 번호 $BUILD)" "$MADE/device.txt"; then
  echo "만든 앱에 빌드 번호 ${BUILD}이 들어가지 않았습니다."
  exit 1
fi

ARCHIVE="$MADE/device/App.xcarchive"
EXPORT="$PRIVATE/export"

if [ "$ACTION" = rehearse ]; then
  # 키가 없으니 서명을 받지 못하고 멈추는 것이 맞다. 설정 파일이나 만든 앱이 틀렸으면 Xcode가 그 전에 알린다.
  echo "키 없이 내보내기를 해 봅니다. 끝까지 가지 못하는 것이 맞습니다."
  status=0
  xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$EXPORT" -exportOptionsPlist "$OPTIONS" \
    > "$LOGS/export-rehearsal.log" 2>&1 || status=$?
  keep_export_files "$LOGS/export-rehearsal.log"
  if grep -q "exportOptionsPlist error" "$LOGS/export-rehearsal.log"; then
    node "$TOOL" explain "$LOGS/export-rehearsal.log"
    exit 1
  fi
  if [ "$status" -eq 0 ]; then
    echo "키 없이도 내보내기가 끝났습니다. 뜻밖의 일이라 Xcode가 쓴 글을 읽어 봐야 합니다."
  else
    echo "내보내기는 끝까지 가지 못했고, 설정 파일이 틀렸다는 글은 없었습니다."
  fi
  echo "연습을 마쳤습니다. Apple에는 아무것도 보내지 않았습니다."
  exit 0
fi

if [ "$ACTION" = upload ]; then
  echo "Apple의 서명을 받아 올립니다."
else
  echo "Apple의 서명을 받아 봅니다."
fi
status=0
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$EXPORT" -exportOptionsPlist "$OPTIONS" \
  -allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID" > "$LOGS/export.log" 2>&1 || status=$?
keep_export_files "$LOGS/export.log"
if [ "$status" -ne 0 ]; then
  if [ "$ACTION" = upload ]; then
    echo "Apple에 올리지 못했습니다."
  else
    echo "Apple의 서명을 받지 못했습니다."
  fi
  node "$TOOL" explain "$LOGS/export.log"
  exit 1
fi

if [ "$ACTION" = upload ]; then
  echo "Apple에 올렸습니다 (빌드 번호 $BUILD). TestFlight에 보이기까지는 몇 분에서 수십 분이 걸립니다."
  exit 0
fi

# 받은 서명을 살펴본다.
ipa=$(find "$EXPORT" -maxdepth 1 -name "*.ipa" | head -n 1)
if [ -z "$ipa" ]; then
  echo "서명된 앱 파일(.ipa)이 만들어지지 않았습니다."
  exit 1
fi
if ! unzip -q "$ipa" -d "$PRIVATE/ipa" > "$LOGS/unzip.log" 2>&1; then
  echo "서명된 앱 파일을 풀지 못했습니다."
  exit 1
fi
app=$(find "$PRIVATE/ipa/Payload" -maxdepth 1 -name "*.app" | head -n 1)
codesign -dvv "$app" > "$LOGS/signature.log" 2>&1 || true
codesign -d --entitlements - "$app" > "$LOGS/entitlements.log" 2>&1 || true
node "$TOOL" signature "$LOGS/signature.log" "$TEAM"
echo "Apple의 서명을 받았습니다. Apple에 올리지는 않았습니다."
