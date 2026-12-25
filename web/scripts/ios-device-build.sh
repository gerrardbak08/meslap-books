#!/bin/bash
# 앱스토어에 올리는 것과 같은 모양(실제 아이폰용)으로 앱이 만들어지는지 본다. 맥에서만 된다.
# 서명은 하지 않으므로 여기서 만든 것을 아이폰에 깔거나 앱스토어에 올릴 수는 없다.
# 쓰는 법: npm run build:app && npx cap sync ios && bash scripts/ios-device-build.sh <결과를 둘 폴더>
set -euo pipefail

OUT=${1:?결과를 둘 폴더를 적어 주세요}
WEB=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
ARCHIVE="$OUT/device/App.xcarchive"
APP="$ARCHIVE/Products/Applications/App.app"

echo "실제 아이폰용으로 앱을 만듭니다."
# 가상 아이폰용으로 만들 때 받아 둔 부품을 다시 받지 않게 같은 폴더(build)를 쓴다.
if ! (cd "$WEB/ios/App" && xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination "generic/platform=iOS" -derivedDataPath "$OUT/build" -archivePath "$ARCHIVE" \
  archive CODE_SIGNING_ALLOWED=NO) > "$OUT/device-build.log.txt" 2>&1; then
  grep -E "error:|ARCHIVE FAILED|fatal" "$OUT/device-build.log.txt" | head -n 40 || true
  tail -n 40 "$OUT/device-build.log.txt"
  exit 1
fi

# 맥이 없는 곳에서도 읽을 수 있게, 만들어진 앱의 정보를 통째로 남겨 둔다.
plutil -convert json -r -o "$OUT/device-info.txt" "$APP/Info.plist"
node "$WEB/scripts/ios-bundle.mjs" "$APP" | tee "$OUT/device.txt"
