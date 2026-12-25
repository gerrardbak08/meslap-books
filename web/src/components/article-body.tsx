"use client";

import { NotebookPen } from "lucide-react";
import { MARK_STYLE } from "@/components/mark-colors";
import type { Block } from "@/lib/books";
import { splitByMarks } from "@/lib/marks";
import { recordsStore, type Mark } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** data-unit은 형광펜과 책갈피가 글 속 위치를 찾는 기준이다. 안에는 원문 글자만 둔다. */
function Text({ unit, text, marks }: { unit: string; text: string; marks: Mark[] }) {
  return (
    <span data-unit={unit}>
      {splitByMarks(unit, text, marks).map((piece, index) => {
        const mark = piece.mark && marks.find(({ id }) => id === piece.mark?.id);
        return mark ? (
          <mark key={index} data-mark={mark.id} className={MARK_STYLE[mark.color].className}>
            {piece.text}
          </mark>
        ) : (
          piece.text
        );
      })}
    </span>
  );
}

/** 메모가 달린 형광펜이 끝나는 자리에 붙는 표시 */
function NoteSigns({ unit, marks }: { unit: string; marks: Mark[] }) {
  return marks
    .filter((mark) => mark.note && mark.segments.at(-1)?.unit === unit)
    .map((mark) => (
      <button key={mark.id} type="button" data-mark={mark.id} aria-label="메모 보기" className="note-sign">
        <NotebookPen aria-hidden className="size-[1em]" />
      </button>
    ));
}

function BlockView({ block, index, marks }: { block: Block; index: number; marks: Mark[] }) {
  const content = (text: string, unit = `${index}`) => (
    <>
      <Text unit={unit} text={text} marks={marks} />
      <NoteSigns unit={unit} marks={marks} />
    </>
  );

  switch (block.t) {
    case "h2":
    case "h3": {
      const Heading = block.t;
      return (
        <Heading>
          {block.tag && <span className="mr-2 text-accent">{block.tag}</span>}
          {content(block.c)}
        </Heading>
      );
    }
    case "p":
    case "lead":
    case "pq":
      return (
        <p className={cn(block.t === "lead" && "font-semibold", block.t === "pq" && "pull-quote")}>
          {content(block.c)}
        </p>
      );
    case "scripture":
      return (
        <blockquote className="scripture">
          <cite className="mb-1 block font-semibold text-accent not-italic">{block.ref}</cite>
          {content(block.c)}
        </blockquote>
      );
    case "list":
      return (
        <ul>
          {block.items.map((item, order) => (
            <li key={order}>{content(item, `${index}.${order}`)}</li>
          ))}
        </ul>
      );
  }
}

export function ArticleBody({ slug, articleId, blocks }: { slug: string; articleId: string; blocks: Block[] }) {
  const { marks } = recordsStore.use();
  const here = marks.filter((mark) => mark.slug === slug && mark.articleId === articleId);
  return blocks.map((block, index) => <BlockView key={index} block={block} index={index} marks={here} />);
}
