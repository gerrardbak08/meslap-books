import path from "node:path";
import type { NextConfig } from "next";

// 화면을 만들 때 한 번 정해, 저장본이 어느 배포본의 것인지 구분한다.
process.env.NEXT_PUBLIC_BUILD ??= process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString(36);

const config: NextConfig = {
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  // 검색이 실행 중에 읽는 책 내용을 배포본에 함께 넣는다.
  outputFileTracingIncludes: { "/api/search": ["./content/**/*"] },
};

export default config;
