import { cn } from "@/lib/utils";

/**
 * 아이폰의 시계 줄 뒤를 화면 바탕색으로 가린다. 위로 올린 글이 시계와 겹쳐 보이지 않는다.
 * 시계 줄이 화면 밖에 따로 있는 곳(사파리, 컴퓨터)에서는 높이가 0이라 보이지 않는다.
 */
export function StatusShade({ surface = false }: { surface?: boolean }) {
  return <div aria-hidden className={cn("fixed inset-x-0 top-0 z-20 h-safe", surface ? "bg-surface" : "bg-background")} />;
}
