"use client";

import { splitTitle, type Part } from "@/lib/parts";
import { readingStore } from "@/lib/storage";

/** 부가 시작될 때 화면을 책 색으로 채우는 간지. 화면 전체가 단추라서 안에는 글자만 둔다. */
export function PartOpener({ slug, part }: { slug: string; part: Part }) {
  const finished = new Set(readingStore.use().finished[slug]);
  const count = part.ids.length;
  const read = part.ids.filter((id) => finished.has(id)).length;
  const { main, sub } = splitTitle(part.title);
  return (
    <span className="part-opener">
      <span className="text-lg font-medium">{part.number}부</span>
      <span className="part-name">
        <span className="title-line">{main}</span>
      </span>
      {sub && <span className="part-side">{sub}</span>}
      <span className="mt-auto pt-6">
        {read === count ? "다 읽음" : read > 0 ? `${count}편 중 ${read}편 읽음` : count === 1 ? "한 편" : `모두 ${count}편`}
      </span>
    </span>
  );
}
