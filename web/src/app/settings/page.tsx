import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { ReadingSettings } from "@/components/reading-settings";

export const metadata: Metadata = { title: "설정" };

export default function SettingsPage() {
  return (
    <PageShell>
      <h1 className="px-5 pt-5 pb-6 text-2xl font-bold">설정</h1>
      <div className="px-5">
        <ReadingSettings />
        <p className="mt-8 text-sm text-muted-foreground">
          읽은 기록과 설정은 이 기기에만 저장됩니다.
        </p>
      </div>
    </PageShell>
  );
}
