import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { TextSection } from "@/components/text-section";
import { policyFor } from "@/lib/policy";
import { IN_APP } from "@/lib/target";

export const metadata: Metadata = { title: "약관·정책" };

export default function PolicyPage() {
  return (
    <PageShell title="약관·정책" back={{ href: "/settings", label: "설정으로" }}>
      {policyFor(IN_APP).map(({ id, title, lines }) => (
        <TextSection key={id} heading={<h2 className="text-lg font-bold">{title}</h2>} lines={lines} />
      ))}
    </PageShell>
  );
}
