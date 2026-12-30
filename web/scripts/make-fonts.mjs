// 제목과 말씀에 쓰는 본명조(Noto Serif KR)에서 책에 나오는 글자만 추려 담는다. 글꼴 전체는 10MB가 넘고, 추리면 0.6MB쯤이다.
// 책을 추가하거나 고쳐서 새 글자가 생기면 다시 실행한다. 빠진 글자가 있는지는 npm test가 본다.
// 실행: npm run make-fonts (글꼴 원본을 GitHub에서 받으므로 인터넷이 있어야 한다)
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifkr/NotoSerifKR%5Bwght%5D.ttf";
const SOURCE_SHA256 = "11f8d5de6f1b79195efba3828aaa2ec95c1178f5ae976fb23c8d53250a9938f3";

export const FONT_FILE = "src/app/fonts/noto-serif-kr-books.woff2";

/** 책과 목록에 나오는 모든 글자. 표지와 화면에 쓰는 영문, 숫자, 기호도 넣는다. */
export async function bookCharacters() {
  const found = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)));
  const collect = (value) => {
    if (typeof value === "string") for (const character of value) found.add(character);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  const content = path.join(webDir, "content");
  collect(JSON.parse(await readFile(path.join(content, "catalog.json"), "utf8")));
  for (const file of await readdir(path.join(content, "books"))) {
    collect(JSON.parse(await readFile(path.join(content, "books", file), "utf8")));
  }
  return found;
}

async function main() {
  const response = await fetch(SOURCE);
  if (!response.ok) throw new Error(`글꼴을 받지 못했습니다 (${response.status}).`);
  const source = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(source).digest("hex");
  if (sha256 !== SOURCE_SHA256) throw new Error(`받은 글꼴이 확인해 둔 것과 다릅니다 (${sha256}).`);
  const characters = await bookCharacters();
  const font = await subsetFont(source, [...characters].join(""), {
    targetFormat: "woff2",
    variationAxes: { wght: { min: 400, max: 600, default: 400 } },
  });
  await writeFile(path.join(webDir, FONT_FILE), font);
  console.log(`글자 ${characters.size}개를 담아 ${FONT_FILE}을 만들었습니다 (${Math.round(font.length / 1024)}KB).`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
