import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { TextSection } from "@/components/text-section";
import { getAbout } from "@/lib/about";

export const metadata: Metadata = { title: "소개" };

const nameClass = "text-xl font-extrabold tracking-tight";

export default async function AboutPage() {
  const { publisher, author, church } = await getAbout();
  const people = [
    { role: "저자", ...author },
    { role: "공동체", ...church },
  ];
  return (
    <PageShell title="소개" back={{ href: "/settings", label: "설정으로" }}>
      <TextSection
        heading={
          <>
            <h2 className={nameClass}>{publisher.name}</h2>
            <p className="mt-1 text-muted-foreground">{publisher.tagline}</p>
          </>
        }
        lines={[...publisher.background, ...publisher.purpose]}
      />
      {people.map(({ role, name, lines }) => (
        <TextSection
          key={role}
          heading={
            <h2 className={nameClass}>
              <span className="mb-0.5 block text-sm font-normal tracking-normal text-muted-foreground">{role}</span>
              {name}
            </h2>
          }
          lines={lines}
        />
      ))}
    </PageShell>
  );
}
