import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { convert } from "fontverter";
import { Blob, Face } from "harfbuzzjs";
import { backgroundOf, bookColors } from "./book-colors.mjs";
import { COVERS } from "./make-covers.mjs";
import { bookCharacters, FONT_FILE } from "./make-fonts.mjs";

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = read("src/app/globals.css");
const catalog = JSON.parse(read("content/catalog.json"));
const slugs = catalog.map(({ slug }) => slug);
const { light, dark } = bookColors(css);

const luminance = (hex) => {
  const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map((part) => {
    const value = parseInt(part, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test("모든 책에 밝은 화면과 어두운 화면의 책 색이 있다", () => {
  assert.deepEqual(Object.keys(light).toSorted(), slugs.toSorted());
  assert.deepEqual(Object.keys(dark).toSorted(), slugs.toSorted());
});

test("두 책이 같은 색을 쓰지 않는다", () => {
  for (const theme of [light, dark]) {
    for (const key of ["ink", "ground"]) assert.equal(new Set(Object.values(theme).map((book) => book[key])).size, slugs.length);
  }
});

test("간지와 본문에서 책 색 글자가 또렷하다 (대비 4.5 이상)", () => {
  const themes = { ":root": light, ".paper": light, ".dark": dark };
  for (const [selector, books] of Object.entries(themes)) {
    const background = backgroundOf(css, selector);
    for (const [slug, { ink, ground }] of Object.entries(books)) {
      assert.ok(contrast(ink, ground) >= 4.5, `${selector} ${slug} 간지 ${contrast(ink, ground).toFixed(2)}`);
      assert.ok(contrast(ink, background) >= 4.5, `${selector} ${slug} 본문 ${contrast(ink, background).toFixed(2)}`);
    }
  }
});

test("표지의 제목과 권 이름이 책 목록과 같다", () => {
  assert.deepEqual(Object.keys(COVERS).toSorted(), slugs.toSorted());
  for (const { slug, title, series, subtitle } of catalog) {
    const { lines, volume } = COVERS[slug];
    assert.equal(lines.join(" "), title);
    // 조직신학 제4권 "구원론 — …"이면 표지에는 "4. 구원론"이라고 적는다.
    const number = /^조직신학 · 제(\d+)권$/.exec(series)?.[1];
    if (!number) assert.equal(volume, undefined, slug);
    else {
      assert.ok(volume.startsWith(`${number}. `), slug);
      assert.ok(subtitle.startsWith(volume.slice(3)), slug);
    }
  }
});

// 히브리어와 헬라어처럼 이 글꼴에 본래 없는 글자는 고운바탕이나 기기 글꼴로 보인다.
test("명조 글꼴에 책의 한글, 숫자, 문장 부호가 모두 들어 있다", async () => {
  const font = await convert(fs.readFileSync(new URL(`../${FONT_FILE}`, import.meta.url)), "sfnt");
  const face = new Face(new Blob(font), 0);
  const has = new Set(face.collectUnicodes());
  const missing = [...(await bookCharacters())].filter((character) => !has.has(character.codePointAt(0)));
  assert.deepEqual(missing.filter((character) => /[\uac00-\ud7a3\x20-\x7e“”‘’·…—–]/.test(character)), []);
});
