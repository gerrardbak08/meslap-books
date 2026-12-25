// 기존 앱(../index.html, ../books/*.json)의 책 내용과 소개 글을 content/ 로 옮긴다.
// 실행: npm run import-books
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const legacyDir = path.resolve(here, "../..");
export const contentDir = path.resolve(here, "../content");

const ENTITIES = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&amp;": "&" };

export function decode(text) {
  return text.replace(/&(?:lt|gt|quot|amp);/g, (entity) => ENTITIES[entity]);
}

const plain = (text) => decode(text.replace(/<br\s*\/?>/g, " ")).replace(/ {2,}/g, " ").trim();

export async function readLegacyCatalog() {
  const html = await readFile(path.join(legacyDir, "index.html"), "utf8");
  const match = html.match(/const BOOK_CATALOG = (\[[\s\S]*?\n\]);/);
  if (!match) throw new Error("index.html에서 BOOK_CATALOG를 찾지 못했습니다.");
  return JSON.parse(match[1]);
}

// index.html 안에 `const 이름 = { ... };` 꼴로 들어 있는 자료를 읽는다.
async function readLegacyObject(name) {
  const html = await readFile(path.join(legacyDir, "index.html"), "utf8");
  const match = html.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`));
  if (!match) throw new Error(`index.html에서 ${name}을 찾지 못했습니다.`);
  return JSON.parse(match[1]);
}

/** 소개 화면의 글: 메스랩북스, 저자, 공동체. */
export async function readLegacyAbout() {
  const publisher = await readLegacyObject("PUBLISHER");
  const { author, church } = await readLegacyObject("ABOUT");
  return {
    publisher: {
      name: publisher.korName,
      tagline: decode(publisher.tagline),
      background: publisher.background.map(decode),
      purpose: publisher.purpose.map(decode),
    },
    author: { name: author.name, lines: author.lines.map(decode) },
    church: { name: church.name, lines: church.lines.map(decode) },
  };
}

export async function readLegacyBook(slug) {
  return JSON.parse(await readFile(path.join(legacyDir, "books", `${slug}.json`), "utf8"));
}

export function convertBlock(block) {
  switch (block.t) {
    case "h2":
    case "h3":
      return { t: block.t, c: decode(block.c), ...(block.tag ? { tag: decode(block.tag) } : {}) };
    case "p":
    case "lead":
    case "pq":
      return { t: block.t, c: decode(block.c) };
    case "scripture":
      return { t: "scripture", ref: decode(block.ref), c: decode(block.c) };
    case "list":
      return { t: "list", items: block.items.map(decode) };
    default:
      throw new Error(`알 수 없는 본문 종류: ${block.t}`);
  }
}

async function main() {
  await mkdir(path.join(contentDir, "books"), { recursive: true });
  const catalog = [];
  for (const meta of await readLegacyCatalog()) {
    const legacy = await readLegacyBook(meta.slug);
    const chapters = legacy.chapters.map((chapter) => ({
      number: chapter.cat,
      title: plain(chapter.catName),
      articles: chapter.articles.map((article) => ({
        id: article.id,
        title: plain(article.title),
        date: article.date,
        url: article.url,
        blocks: article.blocks.map(convertBlock),
      })),
    }));
    await writeFile(
      path.join(contentDir, "books", `${meta.slug}.json`),
      JSON.stringify({ slug: meta.slug, chapters }, null, 1) + "\n",
    );
    catalog.push({
      slug: meta.slug,
      series: plain(meta.series),
      title: plain(meta.title),
      subtitle: plain(meta.subtitle),
      count: chapters.reduce((sum, chapter) => sum + chapter.articles.length, 0),
    });
  }
  await writeFile(path.join(contentDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n");
  await writeFile(path.join(contentDir, "about.json"), JSON.stringify(await readLegacyAbout(), null, 2) + "\n");
  console.log(`${catalog.length}권, ${catalog.reduce((sum, book) => sum + book.count, 0)}편을 옮겼습니다.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
