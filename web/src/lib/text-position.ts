import type { Location } from "@/lib/storage";
import type { Segment } from "@/lib/marks";

const EXCERPT = 60;

const unitsIn = (root: Element) => [...root.querySelectorAll<HTMLElement>("[data-unit]")];

/** 문단 안에서 offset번째 글자가 그려진 자리. 문장 사이의 빈칸처럼 그려지지 않는 글자는 바로 앞 글자의 자리로 본다. */
function charRect(unit: Element, offset: number): DOMRect {
  for (let at = offset; at >= 0; at--) {
    const rect = drawnRect(unit, at);
    if (rect) return rect;
  }
  return unit.getClientRects()[0] ?? unit.getBoundingClientRect();
}

function drawnRect(unit: Element, offset: number): DOMRect | undefined {
  const walker = document.createTreeWalker(unit, NodeFilter.SHOW_TEXT);
  let left = offset;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (left < node.length) {
      const range = document.createRange();
      range.setStart(node, left);
      range.setEnd(node, left + 1);
      return [...range.getClientRects()].find(({ height }) => height > 0);
    }
    left -= node.length;
  }
}

export function rectOf(root: Element, { unit, offset }: Location) {
  const element = root.querySelector(`[data-unit="${CSS.escape(unit)}"]`);
  return element && charRect(element, offset);
}

/** 화면에 처음 보이는 글자의 위치. `reached`는 글 순서대로 거짓에서 참으로 한 번만 바뀐다. */
export function firstLocation(root: Element, reached: (rect: DOMRect) => boolean) {
  for (const element of unitsIn(root)) {
    const text = element.textContent ?? "";
    if (!text || !reached(charRect(element, text.length - 1))) continue;
    let low = 0;
    let high = text.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (reached(charRect(element, middle))) high = middle;
      else low = middle + 1;
    }
    return {
      location: { unit: element.dataset.unit!, offset: low },
      excerpt: text.slice(low, low + EXCERPT).trim(),
    };
  }
  return null;
}

/** 손으로 고른 글자를 문단별 구간으로 바꾼다. 제목과 출처처럼 본문이 아닌 곳은 뺀다. */
export function selectedSegments(root: Element): { segments: Segment[]; text: string } | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;

  const found = unitsIn(root)
    .filter((element) => /^\d/.test(element.dataset.unit!) && range.intersectsNode(element))
    .flatMap((element) => {
      const text = element.textContent ?? "";
      const lengthTo = (node: Node, offset: number) => {
        const before = document.createRange();
        before.setStart(element, 0);
        before.setEnd(node, offset);
        return before.toString().length;
      };
      let start = element.contains(range.startContainer) ? lengthTo(range.startContainer, range.startOffset) : 0;
      let end = element.contains(range.endContainer) ? lengthTo(range.endContainer, range.endOffset) : text.length;
      while (start < end && /\s/.test(text[start]!)) start++;
      while (end > start && /\s/.test(text[end - 1]!)) end--;
      return start < end ? [{ unit: element.dataset.unit!, start, end, text: text.slice(start, end) }] : [];
    });
  if (found.length === 0) return null;
  return {
    segments: found.map(({ unit, start, end }) => ({ unit, start, end })),
    text: found.map(({ text }) => text).join("\n"),
  };
}
