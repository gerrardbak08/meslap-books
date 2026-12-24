"use client";

import { NotebookPen } from "lucide-react";
import { MARK_STYLE } from "@/components/mark-colors";
import { MARK_COLORS, type Mark } from "@/lib/storage";
import { cn } from "@/lib/utils";

type Props = { onColor: (color: Mark["color"]) => void; onNote: () => void };

const itemClass =
  "flex h-16 flex-1 flex-col items-center justify-center gap-1.5 text-xs font-medium active:bg-surface";

export function SelectionBar({ onColor, onNote }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="고른 글"
      // 버튼을 누를 때 골라 둔 글자가 풀리지 않게 한다.
      onPointerDown={(event) => event.preventDefault()}
      className="absolute inset-x-0 bottom-0 z-10 border-t bg-background pb-safe"
    >
      <div className="flex px-3">
        {MARK_COLORS.map((color) => (
          <button key={color} type="button" className={itemClass} onClick={() => onColor(color)}>
            <span aria-hidden className={cn("size-6 rounded-full", MARK_STYLE[color].className)} />
            {MARK_STYLE[color].label}
          </button>
        ))}
        <button type="button" className={itemClass} onClick={onNote}>
          <NotebookPen aria-hidden className="size-6" strokeWidth={1.75} />
          메모
        </button>
      </div>
    </div>
  );
}
