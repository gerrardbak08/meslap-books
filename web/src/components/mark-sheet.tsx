"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { MARK_STYLE } from "@/components/mark-colors";
import { Button } from "@/components/ui/button";
import { MARK_COLORS, removeMark, saveMark, type Mark } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** 형광펜 하나의 색과 메모를 고친다. 저장하기 전에는 아무것도 바뀌지 않는다. */
export function MarkSheet({ mark, isNew, onClose }: { mark: Mark; isNew: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [color, setColor] = useState(mark.color);
  const [note, setNote] = useState(mark.note);

  useEffect(() => ref.current?.showModal(), []);

  const save = () => {
    saveMark({ ...mark, color, note: note.trim() });
    ref.current?.close();
  };
  const remove = () => {
    removeMark(mark.id);
    ref.current?.close();
  };

  return (
    <BottomSheet ref={ref} title={isNew ? "메모 쓰기" : "형광펜과 메모"} onClose={onClose}>
      <p className="line-clamp-3 font-book leading-relaxed whitespace-pre-line">{mark.text}</p>
      <fieldset className="mt-4 flex gap-2">
        <legend className="sr-only">형광펜 색</legend>
        {MARK_COLORS.map((value) => (
          <label
            key={value}
            className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 text-sm has-checked:border-primary has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="mark-color"
              className="sr-only"
              checked={color === value}
              onChange={() => setColor(value)}
            />
            <span aria-hidden className={cn("size-5 rounded-full", MARK_STYLE[value].className)} />
            {MARK_STYLE[value].label}
          </label>
        ))}
      </fieldset>
      <label className="mt-4 block">
        <span className="mb-2 block text-sm font-semibold">메모</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
          rows={4}
          placeholder="이 구절에서 떠오른 생각을 적어 두세요"
          className="block w-full resize-none rounded-lg bg-surface p-3 text-base placeholder:text-muted-foreground"
        />
      </label>
      <div className="mt-4 flex gap-2">
        {!isNew && (
          <Button variant="secondary" onClick={remove}>
            <Trash2 aria-hidden className="size-5" />
            지우기
          </Button>
        )}
        <Button className="flex-1" onClick={save}>
          저장
        </Button>
      </div>
    </BottomSheet>
  );
}
