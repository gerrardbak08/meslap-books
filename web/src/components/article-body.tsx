"use client";

import { NotebookPen } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { MARK_STYLE } from "@/components/mark-colors";
import type { Block } from "@/lib/books";
import { splitByMarks } from "@/lib/marks";
import { rolesOf, verseNumbers, type Role } from "@/lib/roles";
import { recordsStore, type Mark } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** data-unit은 형광펜과 책갈피가 글 속 위치를 찾는 기준이다. 안에는 원문 글자만 둔다. */
function Text({ unit, text, marks, verses }: { unit: string; text: string; marks: Mark[]; verses?: boolean }) {
  const numbers = verses ? verseNumbers(text) : [];
  let from = 0;
  /** 절 번호는 작게 올려 쓴다. 글자 수는 그대로여서 형광펜 자리가 밀리지 않는다. */
  const withNumbers = (piece: string) => {
    const start = from;
    from += piece.length;
    const parts: ReactNode[] = [];
    let at = start;
    for (const number of numbers) {
      if (number.start < at || number.end > from) continue;
      // 번호와 첫 글자를 묶어, 번호만 줄 끝에 남지 않게 한다.
      const first = Math.min(number.end + 1, from);
      parts.push(
        text.slice(at, number.start),
        <span key={number.start} className="whitespace-nowrap">
          <sup>{text.slice(number.start, number.end)}</sup>
          {text.slice(number.end, first)}
        </span>,
      );
      at = first;
    }
    return [...parts, text.slice(at, from)];
  };
  return (
    <span data-unit={unit}>
      {splitByMarks(unit, text, marks).map((piece, index) => {
        const mark = piece.mark && marks.find(({ id }) => id === piece.mark?.id);
        return mark ? (
          <mark key={index} data-mark={mark.id} className={MARK_STYLE[mark.color].className}>
            {withNumbers(piece.text)}
          </mark>
        ) : (
          <Fragment key={index}>{withNumbers(piece.text)}</Fragment>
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

/** 원고의 줄 하나. 무슨 줄인지(role)에 따라 모양만 달리하고, 글과 순서는 원고 그대로 둔다. */
function Line({ block, index, marks, role }: { block: Block; index: number; marks: Mark[]; role: Role }) {
  if (role === "skip") return null;
  const content = (text: string, { unit = `${index}`, verses = false } = {}) => (
    <>
      <Text unit={unit} text={text} marks={marks} verses={verses} />
      <NoteSigns unit={unit} marks={marks} />
    </>
  );

  if (block.t === "list") {
    return (
      <ul>
        {block.items.map((item, order) => (
          <li key={order}>{content(item, { unit: `${index}.${order}` })}</li>
        ))}
      </ul>
    );
  }
  if (block.t === "scripture") {
    return (
      <blockquote className="verse">
        <cite className="verse-ref">{block.ref}</cite>
        {content(block.c, { verses: true })}
      </blockquote>
    );
  }

  const tag = "tag" in block && block.tag && <span className="mr-2">{block.tag}</span>;
  switch (role) {
    case "ref":
      return <p className="verse-ref">{content(block.c)}</p>;
    case "verse":
      return <p className="verse">{content(block.c, { verses: true })}</p>;
    case "outline":
      return <p className="outline-line">{content(block.c)}</p>;
    case "heading":
      return (
        <h2>
          <span className="title-line">
            {tag}
            {content(block.c)}
          </span>
        </h2>
      );
    case "sub":
      return (
        <h3>
          {tag}
          {content(block.c)}
        </h3>
      );
    case "lead":
      return (
        <p className="lead-line">
          {tag}
          {content(block.c)}
        </p>
      );
    case "body":
      return <p className={cn(block.t === "pq" && "pull-quote")}>{content(block.c)}</p>;
  }
}

export function ArticleBody({ slug, articleId, blocks }: { slug: string; articleId: string; blocks: Block[] }) {
  const { marks } = recordsStore.use();
  const here = marks.filter((mark) => mark.slug === slug && mark.articleId === articleId);
  const roles = rolesOf(blocks);
  return blocks.map((block, index) => (
    <Line key={index} block={block} index={index} marks={here} role={roles[index]!} />
  ));
}
