#!/bin/bash
# 앱스토어에 올리는 것과 같은 모양(실제 아이폰용)으로 앱이 만들어지는지 본다. 맥에서만 된다.
# 평소에는 서명하지 않으므로 여기서 만든 것을 아이폰에 깔거나 앱스토어에 올릴 수는 없다.
# 쓰는 법: npm run build:app && npx cap sync ios && bash scripts/ios-device-build.sh <결과를 둘 폴더>
#
# Apple에 올릴 앱을 만들 때(scripts/ios-upload.sh)는 SIGN=adhoc TEAM=<팀 번호> BUILD_NUMBER=<빌드 번호>를 주어 부른다.
# 그러면 인증서 없이 임시 서명만 하고 팀을 적어 둔다. 진짜 서명은 내보내는 단계에서 Apple이 한다.
# Apple의 자동 빌드(Xcode Cloud)가 쓰는 설정과 같다 (Apple 개발자 포럼 756119).
set -euo pipefail

OUT=${1:?결과를 둘 폴더를 적어 주세요}
WEB=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
ARCHIVE="$OUT/device/App.xcarchive"
APP="$ARCHIVE/Products/Applications/App.app"

case "${SIGN:-none}" in
  none) settings=(CODE_SIGNING_ALLOWED=NO) ;;
  adhoc)
    settings=(CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES CODE_SIGN_STYLE=Automatic
      "DEVELOPMENT_TEAM=${TEAM:?SIGN=adhoc에는 팀 번호(TEAM)가 있어야 합니다}")
    ;;
  *)
    echo "SIGN은 none이나 adhoc이어야 합니다: $SIGN"
    exit 2
    ;;
esac
# 빌드 번호를 주지 않으면 프로젝트에 적힌 번호를 쓴다.
if [ -n "${BUILD_NUMBER:-}" ]; then settings+=("CURRENT_PROJECT_VERSION=$BUILD_NUMBER"); fi

echo "실제 아이폰용으로 앱을 만듭니다."
# 가상 아이폰용으로 만들 때 받아 둔 부품을 다시 받지 않게 같은 폴더(build)를 쓴다.
if ! (cd "$WEB/ios/App" && xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination "generic/platform=iOS" -derivedDataPath "$OUT/build" -archivePath "$ARCHIVE" \
  archive "${settings[@]}") > "$OUT/device-build.log.txt" 2>&1; then
  grep -E "error:|ARCHIVE FAILED|fatal" "$OUT/device-build.log.txt" | head -n 40 || true
  tail -n 40 "$OUT/device-build.log.txt"
  exit 1
fi

# 맥이 없는 곳에서도 읽을 수 있게, 만들어진 앱의 정보를 통째로 남겨 둔다.
plutil -convert json -r -o "$OUT/device-info.txt" "$APP/Info.plist"
node "$WEB/scripts/ios-bundle.mjs" "$APP" | tee "$OUT/device.txt"
