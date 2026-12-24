import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { ReadingSettings } from "@/components/reading-settings";

export const metadata: Metadata = { title: "설정" };

export default function SettingsPage() {
  return (
    <PageShell title="설정">
      <div className="px-5 pt-3">
        <ReadingSettings />
        <p className="mt-8 text-sm text-muted-foreground">
          읽은 곳, 형광펜, 메모, 책갈피, 설정은 이 기기에만 저장됩니다. 아이폰 사파리는 일주일쯤 열지 않은
          사이트의 기록을 지울 수 있습니다. 공유 버튼에서 “홈 화면에 추가”를 누르고, 그 아이콘으로 열어 쓰세요.
        </p>
      </div>
    </PageShell>
  );
}
