import type { ReactNode } from "react";

/** 소개와 약관처럼 글로만 된 화면의 한 묶음. 묶음 사이는 책 소개 화면처럼 굵은 띠로 나눈다. */
export function TextSection({ heading, lines }: { heading: ReactNode; lines: string[] }) {
  return (
    <section className="border-b-8 border-surface px-5 py-6 first-of-type:pt-3 last:border-b-0">
      {heading}
      <div className="mt-4 space-y-3 leading-7">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}
