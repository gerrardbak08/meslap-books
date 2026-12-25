import type { MetadataRoute } from "next";

// 앱에 넣을 화면으로 내보낼 때도 파일로 만들어지게 한다.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "메스랩북스",
    short_name: "메스랩북스",
    description: "박상혁 목사의 말씀 묵상을 주제별로 엮은 모바일 전자책",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-192-maskable.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
