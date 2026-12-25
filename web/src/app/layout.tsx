import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/gowun-batang/400.css";
import "@fontsource/gowun-batang/700.css";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { KeepRecords } from "@/components/keep-records";
import { OfflineSetup } from "@/components/offline-setup";
import { StatusShade } from "@/components/status-shade";
import { SystemLook } from "@/components/system-look";
import { IN_APP } from "@/lib/target";

export const metadata: Metadata = {
  title: { default: "메스랩북스", template: "%s | 메스랩북스" },
  description: "박상혁 목사의 말씀 묵상을 주제별로 엮은 모바일 전자책",
  appleWebApp: { capable: true, title: "메스랩북스", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" data-app={IN_APP || undefined} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" themes={["light", "paper", "dark"]} defaultTheme="system" enableColorScheme={false}>
          <StatusShade />
          {children}
          {IN_APP ? (
            <>
              <SystemLook />
              <KeepRecords />
            </>
          ) : (
            <OfflineSetup />
          )}
        </ThemeProvider>
      </body>
    </html>
  );
}
