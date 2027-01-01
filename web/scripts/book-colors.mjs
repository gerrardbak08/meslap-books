// globals.css에 적힌 책 색을 읽는다. 표지를 만드는 도구(make-covers)와 시험이 함께 쓴다.
import { fromOklch } from "./make-icons.mjs";

const BOOK = /^(\.dark )?\[data-book="([a-z-]+)"\] \{\s*--book-ink: (#[0-9a-f]{6});\s*--book-ground: (#[0-9a-f]{6});\s*\}/gm;

/** 책마다 글자 색(ink)과 간지 바탕 색(ground). 종이 화면은 밝은 화면과 같다. */
export function bookColors(css) {
  const colors = { light: {}, dark: {} };
  for (const [, dark, slug, ink, ground] of css.matchAll(BOOK)) colors[dark ? "dark" : "light"][slug] = { ink, ground };
  return colors;
}

/** 화면 색(`:root`, `.paper`, `.dark`)의 바탕색 */
export function backgroundOf(css, selector) {
  const block = css.slice(css.indexOf(`\n${selector}`));
  const [, ...numbers] = /--background: oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/.exec(block);
  return "#" + fromOklch(...numbers.map(Number)).map((value) => value.toString(16).padStart(2, "0")).join("");
}
