import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  // 검색이 실행 중에 읽는 책 내용을 배포본에 함께 넣는다.
  outputFileTracingIncludes: { "/api/search": ["./content/**/*"] },
};

export default config;
