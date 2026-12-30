// 표지 13장을 만든다. 책 색 바탕에 영어 낱말, 제목, 권 이름만 둔다. 색은 globals.css의 책 색(밝은 화면)이다.
// 서재에서는 폭 134px로 작게 보이므로, 종이책 표지보다 제목을 크게 하고 줄을 다시 나눴다.
// 실행: npm run make-covers (Playwright와 Chromium이 있는 컴퓨터에서)
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bookColors } from "./book-colors.mjs";
import { FONT_FILE } from "./make-fonts.mjs";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const COVERS = {
  "spirit-guide": { word: "follow", lines: ["성령의 인도하심을", "따라가는", "복된 삶의 지침"] },
  "spirit-secret": { word: "light", lines: ["성령의 인도하심을", "따라가는", "복된 삶의 비결"] },
  "blessed-church": { word: "flow", lines: ["예수 이름의", "권세가 흐르는", "복된 교회"] },
  "blessed-family": { word: "home", lines: ["하나님이", "기뻐하시는", "복된 가정"] },
  prayer: { word: "pray", lines: ["기도,", "주님과의 소통"] },
  "bible-guide": { word: "stand", lines: ["말씀 앞에", "서다"] },
  "doctrine-god": { word: "I am", lines: ["하나님은", "어떤 분이신가"], volume: "1. 신론" },
  "doctrine-man": { word: "human", lines: ["존귀한 인간,", "그리고 죄"], volume: "2. 인간론" },
  "doctrine-christ": { word: "know", lines: ["예수 그리스도를", "아는 지식"], volume: "3. 기독론" },
  "doctrine-salvation": { word: "grace", lines: ["은혜로", "받은 구원"], volume: "4. 구원론" },
  "doctrine-spirit": { word: "walk", lines: ["성령을 따라", "사는 삶"], volume: "5. 성령론" },
  "doctrine-church": { word: "gather", lines: ["교회를", "아는 지식"], volume: "6. 교회론" },
  "doctrine-last": { word: "hope", lines: ["마지막 때와", "영원한 소망"], volume: "7. 종말론" },
};

function coverHtml({ word, lines, volume }, { ink, ground }) {
  const file = (name) => pathToFileURL(path.join(webDir, name)).href;
  return `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Title; src: url("${file(FONT_FILE)}"); font-weight: 400 600; }
@font-face { font-family: Plain; src: url("${file("node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2")}"); font-weight: 45 920; }
* { margin: 0; }
body { position: relative; width: 480px; height: 720px; background: ${ink}; color: ${ground}; font-family: Title; text-align: center; }
p { position: absolute; width: 100%; }
.word { top: 92px; font-size: 62px; font-weight: 500; line-height: 1; letter-spacing: .08em; text-indent: .08em; }
.title { top: 190px; color: white; font-size: 55px; font-weight: 600; line-height: 1.36; letter-spacing: -.04em; }
.volume { display: block; margin-top: 34px; color: ${ground}; font-size: 36px; font-weight: 500; letter-spacing: -.02em; }
.house { bottom: 46px; color: rgb(255 255 255 / .62); font: 500 19px Plain; }
</style><p class="word">${word}</p>
<p class="title">${lines.join("<br>")}${volume ? `<span class="volume">{ ${volume} }</span>` : ""}</p>
<p class="house">MESLAP BOOKS</p>`;
}

async function main() {
  const require = createRequire(import.meta.url);
  const { chromium } = require("playwright");
  const sharp = require("sharp");
  const colors = bookColors(await readFile(path.join(webDir, "src/app/globals.css"), "utf8")).light;
  const page = path.join(await mkdtemp(path.join(os.tmpdir(), "covers-")), "cover.html");
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 480, height: 720 } });
  for (const [slug, cover] of Object.entries(COVERS)) {
    await writeFile(page, coverHtml(cover, colors[slug]));
    await tab.goto(pathToFileURL(page).href);
    await tab.evaluate(() => document.fonts.ready);
    await sharp(await tab.screenshot()).webp({ quality: 92 }).toFile(path.join(webDir, `public/covers/${slug}.webp`));
  }
  await browser.close();
  console.log(`표지 ${Object.keys(COVERS).length}장을 만들었습니다.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
