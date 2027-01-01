"use client";

import { NotebookPen } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { MARK_STYLE } from "@/components/mark-colors";
import type { Block } from "@/lib/books";
import { splitByMarks } from "@/lib/marks";
import { openingOf, readingOrder, refPrefix, rolesOf, verseNumbers, type Role } from "@/lib/roles";
import { sentencesOf } from "@/lib/sentences";
import { recordsStore, type Mark } from "@/lib/storage";
import { cn } from "@/lib/utils";

type Cut = "verses" | "sentences";

/** 이보다 긴 문장은 두 쪽에 걸쳐도 된다. 통째로 넘기면 앞쪽이 크게 빈다. */
const LONG_SENTENCE = 120;

/** data-unit은 형광펜과 책갈피가 글 속 위치를 찾는 기준이다. 안에는 원문 글자만 둔다. */
function Text({ unit, text, marks, cut, prefix = 0 }: { unit: string; text: string; marks: Mark[]; cut?: Cut; prefix?: number }) {
  const numbers = cut === "verses" ? verseNumbers(text) : [];
  /** 절 번호는 작게 올려 쓴다. 글자 수는 그대로여서 형광펜 자리가 밀리지 않는다. */
  const withNumbers = (from: number, to: number) => {
    const parts: ReactNode[] = [];
    let at = from;
    for (const number of numbers) {
      if (number.start < at || number.end > to) continue;
      // 번호와 첫 글자를 묶어, 번호만 줄 끝에 남지 않게 한다.
      const first = Math.min(number.end + 1, to);
      parts.push(
        text.slice(at, number.start),
        <span key={number.start} className="whitespace-nowrap">
          <sup>{text.slice(number.start, number.end)}</sup>
          {text.slice(number.end, first)}
        </span>,
      );
      at = first;
    }
    return [...parts, text.slice(at, to)];
  };

  const pieces = splitByMarks(unit, text, marks);
  /** from부터 to까지의 글자와, 그 안에서 끝나는 형광펜의 메모 표시 */
  const draw = (from: number, to: number) => {
    let end = 0;
    const drawn = pieces.map((piece) => {
      const start = Math.max(end, from);
      end += piece.text.length;
      const stop = Math.min(end, to);
      if (start >= stop) return null;
      const mark = piece.mark && marks.find(({ id }) => id === piece.mark?.id);
      return mark ? (
        <mark key={start} data-mark={mark.id} className={MARK_STYLE[mark.color].className}>
          {withNumbers(start, stop)}
        </mark>
      ) : (
        <Fragment key={start}>{withNumbers(start, stop)}</Fragment>
      );
    });
    return [...drawn, <NoteSigns key="notes" unit={unit} marks={marks} from={from} to={to} last={to === text.length} />];
  };

  return (
    <span data-unit={unit}>
      {prefix > 0 && <span hidden>{text.slice(0, prefix)}</span>}
      {cut === "sentences"
        ? sentencesOf(text).map(({ start, end }) => (
            <span key={start} className="sentence" data-long={end - start > LONG_SENTENCE || undefined}>
              {draw(start, end)}
            </span>
          ))
        : draw(prefix, text.length)}
    </span>
  );
}

/** 메모가 달린 형광펜이 끝나는 문장에 붙는 표시. 글자가 없어 글 속 위치를 밀지 않는다. */
function NoteSigns({ unit, marks, from, to, last }: { unit: string; marks: Mark[]; from: number; to: number; last: boolean }) {
  return marks
    .filter((mark) => {
      const end = mark.segments.at(-1);
      return mark.note && end?.unit === unit && end.end > from && (end.end <= to || last);
    })
    .map((mark) => (
      <button key={mark.id} type="button" data-mark={mark.id} aria-label="메모 보기" className="note-sign">
        <NotebookPen aria-hidden className="size-[1em]" />
      </button>
    ));
}

/** 원고의 줄 하나. 무슨 줄인지(role)에 따라 모양만 달리하고, 글과 순서는 원고 그대로 둔다. */
function Line({ block, index, marks, role }: { block: Block; index: number; marks: Mark[]; role: Role }) {
  if (role === "skip") return null;
  const content = (text: string, { unit = `${index}`, cut, prefix }: { unit?: string; cut?: Cut; prefix?: number } = {}) => (
    <Text unit={unit} text={text} marks={marks} cut={cut} prefix={prefix} />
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
        {content(block.c, { cut: "verses" })}
        <cite className="verse-ref">{block.ref}</cite>
      </blockquote>
    );
  }

  const tag = "tag" in block && block.tag && <span className="mr-2">{block.tag}</span>;
  switch (role) {
    case "ref":
      return <p className="verse-ref">{content(block.c, { prefix: refPrefix(block.c).length })}</p>;
    case "verse":
      return <p className="verse">{content(block.c, { cut: "verses" })}</p>;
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
    case "number":
      return <p className="number-line">{content(block.c)}</p>;
    case "lead":
      return (
        <p className="lead-line">
          {tag}
          {content(block.c, { cut: "sentences" })}
        </p>
      );
    case "body":
      return <p className={cn(block.t === "pq" && "pull-quote")}>{content(block.c, { cut: "sentences" })}</p>;
  }
}

export function ArticleBody({ slug, articleId, title, blocks }: { slug: string; articleId: string; title: ReactNode; blocks: Block[] }) {
  const { marks } = recordsStore.use();
  const here = marks.filter((mark) => mark.slug === slug && mark.articleId === articleId);
  const roles = rolesOf(blocks);
  const lines = (from: number, to: number) =>
    readingOrder(roles.slice(from, to)).map((step) => {
      const index = from + step;
      return <Line key={index} block={blocks[index]!} index={index} marks={here} role={roles[index]!} />;
    });
  const opening = openingOf(blocks, roles);
  return (
    <>
      <header className="opening">{title}</header>
      {opening > 0 && <div className="opening-verse">{lines(0, opening)}</div>}
      {lines(opening, blocks.length)}
    </>
  );
}
