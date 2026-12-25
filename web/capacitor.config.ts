import type { CapacitorConfig } from "@capacitor/cli";

// 아이폰 앱 틀 설정. 화면은 npm run build:app 이 out 폴더에 만든 것을 넣는다.
const config: CapacitorConfig = {
  // 앱스토어에 처음 올린 뒤에는 바꿀 수 없다.
  appId: "com.meslap.books",
  appName: "메스랩북스",
  webDir: "out",
  // 링크를 길게 눌렀을 때 사파리 미리 보기가 뜨지 않게 한다.
  ios: { allowsLinkPreview: false },
};

export default config;
