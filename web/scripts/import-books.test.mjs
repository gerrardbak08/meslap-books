import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { contentDir, convertBlock, decode, legacyDir, readLegacyBook, readLegacyCatalog } from "./import-books.mjs";

const readJson = async (file) => JSON.parse(await readFile(path.join(contentDir, file), "utf8"));

// 가져오기 코드와 무관하게 원본 글자를 모두 모은다.
const NAMED = { lt: "<", gt: ">", quot: '"', amp: "&" };
const textOf = (block) =>
  [block.tag, block.ref, block.c, ...(block.items ?? [])].filter((text) => text !== undefined);
const unescape = (text) => text.replace(/&(lt|gt|quot|amp);/g, (_, name) => NAMED[name]);

test("이중으로 풀지 않고 특수문자를 한 번만 되돌린다", () => {
  assert.equal(decode("&lt;요한복음&gt; &quot;말씀&quot; &amp;lt;"), '<요한복음> "말씀" &lt;');
});

test("모르는 본문 종류는 조용히 버리지 않고 멈춘다", () => {
  assert.throws(() => convertBlock({ t: "image", c: "" }));
});

test("모든 책의 글과 본문이 원본과 한 글자도 다르지 않다", async () => {
  const legacyCatalog = await readLegacyCatalog();
  const catalog = await readJson("catalog.json");
  assert.deepEqual(catalog.map((b) => b.slug), legacyCatalog.map((b) => b.slug));

  for (const meta of catalog) {
    const before = (await readLegacyBook(meta.slug)).chapters;
    const after = (await readJson(`books/${meta.slug}.json`)).chapters;
    assert.equal(after.length, before.length, meta.slug);
    const old = before.flatMap((c) => c.articles);
    const now = after.flatMap((c) => c.articles);
    assert.equal(meta.count, old.length, meta.slug);
    assert.deepEqual(now.map((a) => a.id), old.map((a) => a.id));
    old.forEach((article, i) => {
      assert.deepEqual(now[i].blocks.map((b) => b.t), article.blocks.map((b) => b.t), article.id);
      assert.deepEqual(now[i].blocks.flatMap(textOf), article.blocks.flatMap(textOf).map(unescape), article.id);
    });
  }
});

// 가져오기 코드와 무관하게 기존 앱의 소개 글을 읽는다.
const legacyConst = async (name) => {
  const html = await readFile(path.join(legacyDir, "index.html"), "utf8");
  return JSON.parse(html.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1]);
};

test("소개 글이 기존 앱과 한 글자도 다르지 않다", async () => {
  const about = await readJson("about.json");
  const publisher = await legacyConst("PUBLISHER");
  const { author, church } = await legacyConst("ABOUT");
  assert.deepEqual(about, {
    publisher: {
      name: publisher.korName,
      tagline: publisher.tagline,
      background: publisher.background.map(unescape),
      purpose: publisher.purpose.map(unescape),
    },
    author: { name: author.name, lines: author.lines.map(unescape) },
    church: { name: church.name, lines: church.lines.map(unescape) },
  });
});

test("모든 책에 표지가 있다", async () => {
  const covers = await readdir(path.join(contentDir, "../public/covers"));
  const slugs = (await readJson("catalog.json")).map(({ slug }) => `${slug}.webp`);
  assert.deepEqual(covers.toSorted(), slugs.toSorted());
});
