import path from "node:path";
import type { NextConfig } from "next";

// 화면을 만들 때 한 번 정해, 저장본이 어느 배포본의 것인지 구분한다.
process.env.NEXT_PUBLIC_BUILD ??= process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36);

// npm run build:app 으로 만들면 아이폰 앱에 넣을 화면이 된다.
const forApp = process.env.NEXT_PUBLIC_TARGET === "app";

const config: NextConfig = {
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  env: { NEXT_PUBLIC_TARGET: forApp ? "app" : "web" },
  ...(forApp
    ? {
        // 서버 없이 열리는 파일로 out 폴더에 내보낸다. 이름이 .app.ts로 끝나는 길은 앱에만 들어간다.
        output: "export",
        images: { unoptimized: true },
        pageExtensions: ["tsx", "ts", "app.ts"],
      }
    : {
        // 이름이 .web.ts로 끝나는 길은 서버가 있는 웹에만 들어간다.
        pageExtensions: ["tsx", "ts", "web.ts"],
        // 검색이 실행 중에 읽는 책 내용을 배포본에 함께 넣는다.
        outputFileTracingIncludes: { "/api/search": ["./content/**/*"] },
      }),
};

export default config;
