// 홈 화면 아이콘 "책을 열면 빛"을 그려, 앱이 쓰는 아이콘 파일을 모두 만든다.
// 먹색 바탕에 펼친 흰 책, 책 위로 반쯤 떠오른 금색 해. 색은 src/app/globals.css의 밝은 화면 색을 그대로 가져온다.
// 모양이나 색을 바꿀 때는 이 파일(또는 globals.css)을 고친 뒤 다시 실행한다. 그림 파일을 직접 고치지 않는다.
// 실행: npm run make-icons
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import zlib from "node:zlib";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 그림은 가로세로 1024칸 위에 그린다.
const CANVAS = 1024;
const MIDDLE = CANVAS / 2;
// 책: 펼친 두 장. 바깥쪽이 높고 가운데(책등)가 낮다. 오른쪽 장은 왼쪽 장을 뒤집은 것이다.
const LEFT_PAGE = [[190, 431.5], [512, 535.5], [512, 735.5], [190, 631.5]];
const PAGES = [LEFT_PAGE, LEFT_PAGE.map(([x, y]) => [CANVAS - x, y])];
// 장의 가장자리를 이만큼 불려 꼭짓점을 살짝 둥글린다.
const PAGE_EDGE = 5;
// 해와 두 장은 서로 닿지 않는 세 조각이다. 조각 사이의 틈은 이 너비다.
const GAP = 14;
// 해: 책 위로 반쯤 떠오른 원. 책에 가려질 아래쪽은 그리지 않고, 책 위 가장자리보다 틈만큼 위에서 끝낸다.
const SUN = { x: MIDDLE, y: 493.5, radius: 210 };
// 책 위 가장자리가 바깥으로 갈수록 올라가는 기울기, 그리고 해가 끝나는 선이 책등 위에서 지나는 높이.
const PAGE_SLOPE = (LEFT_PAGE[1][1] - LEFT_PAGE[0][1]) / (LEFT_PAGE[1][0] - LEFT_PAGE[0][0]);
const SUN_FLOOR = LEFT_PAGE[1][1] - GAP - PAGE_EDGE;
// 두 장 사이의 골. 바탕색으로 칠해 두 장을 위에서 아래까지 가른다(아래로는 넉넉히 길게 둔다).
const GUTTER = { left: MIDDLE - GAP / 2, top: LEFT_PAGE[1][1] - PAGE_EDGE - 1, right: MIDDLE + GAP / 2, bottom: LEFT_PAGE[2][1] + PAGE_EDGE + 40 };
// 해 꼭대기(283.5)부터 책 아래 끝(740.5)까지가 세로 한가운데에 온다.
// 브라우저가 그대로 보여 주는 그림은 모서리를 미리 깎아 둔다. 아이폰과 안드로이드는 스스로 깎으므로 네모를 가득 채워 준다.
const ROUNDING = 224;

export const ICON_SVG = "src/app/icon.svg";
export const ICON_FILES = [
  { path: "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", size: 1024, rounded: false },
  { path: "src/app/apple-icon.png", size: 180, rounded: false },
  { path: "public/icon-192-maskable.png", size: 192, rounded: false },
  { path: "public/icon-512-maskable.png", size: 512, rounded: false },
  { path: "public/icon-192.png", size: 192, rounded: true },
  { path: "public/icon-512.png", size: 512, rounded: true },
];

const clamp = (value) => Math.min(1, Math.max(0, value));

/** oklch 색을 그림 파일에 적는 색(sRGB, 0~255)으로 바꾼다. */
export function fromOklch(lightness, chroma, hue) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((linear) => {
    const value = clamp(linear);
    return Math.round((value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055) * 255);
  });
}

/** globals.css(밝은 화면)에서 아이콘의 세 가지 색을 읽는다. */
export function iconColors(css) {
  const light = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
  const token = (name) => {
    const found = light.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`));
    if (!found) throw new Error(`globals.css의 밝은 화면에서 --${name} 색을 찾지 못했습니다.`);
    return fromOklch(Number(found[1]), Number(found[2]), Number(found[3]));
  };
  return { ground: token("foreground"), book: token("background"), sun: token("icon-sun") };
}

const hex = (color) => "#" + color.map((value) => value.toString(16).padStart(2, "0")).join("");

// 그림 파일에 적는 숫자는 소수 둘째 자리까지만 적는다.
const tidy = (value) => Number(value.toFixed(2));

/** 주소창에 쓰는 그림(icon.svg). */
export function iconSvg(colors) {
  const ground = hex(colors.ground);
  const book = hex(colors.book);
  const page = (points) =>
    `  <polygon points="${points.map((point) => point.join(",")).join(" ")}" fill="${book}" stroke="${book}" stroke-width="${PAGE_EDGE * 2}" stroke-linejoin="round"/>`;
  // 해가 보이는 곳: 책 위 가장자리(양옆으로 늘인 선)보다 틈만큼 위쪽.
  const atSide = tidy(SUN_FLOOR - PAGE_SLOPE * MIDDLE);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" role="img" aria-label="메스랩북스">`,
    "  <!-- scripts/make-icons.mjs가 만든 파일. 직접 고치지 않는다. -->",
    `  <clipPath id="above-book"><polygon points="0,0 ${CANVAS},0 ${CANVAS},${atSide} ${MIDDLE},${SUN_FLOOR} 0,${atSide}"/></clipPath>`,
    `  <rect width="${CANVAS}" height="${CANVAS}" rx="${ROUNDING}" fill="${ground}"/>`,
    `  <circle cx="${SUN.x}" cy="${SUN.y}" r="${SUN.radius}" fill="${hex(colors.sun)}" clip-path="url(#above-book)"/>`,
    ...PAGES.map(page),
    `  <rect x="${GUTTER.left}" y="${GUTTER.top}" width="${GUTTER.right - GUTTER.left}" height="${GUTTER.bottom - GUTTER.top}" fill="${ground}"/>`,
    "</svg>",
    "",
  ].join("\n");
}

// 해가 끝나는 선까지 거리. 선 위쪽(해가 보이는 쪽)이면 음수.
function sunFloorDistance(x, y) {
  return (y + PAGE_SLOPE * Math.abs(x - MIDDLE) - SUN_FLOOR) / Math.hypot(1, PAGE_SLOPE);
}

// 둥근 네모의 가장자리까지 거리. 안쪽이면 음수.
function boxDistance(x, y, center, half, corner) {
  const qx = Math.abs(x - center) - half + corner;
  const qy = Math.abs(y - center) - half + corner;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner;
}

// 네모의 가장자리까지 거리. 안쪽이면 음수.
function rectDistance(x, y, { left, top, right, bottom }) {
  const qx = Math.max(left - x, x - right);
  const qy = Math.max(top - y, y - bottom);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
}

// 다각형의 가장자리까지 거리. 안쪽이면 음수.
function polygonDistance(x, y, points) {
  let nearest = Infinity;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    const along = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    nearest = Math.min(nearest, Math.hypot(x - ax - along * (bx - ax), y - ay - along * (by - ay)));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -nearest : nearest;
}

/** 아이콘을 size×size 점으로 그린다. 한 점은 빨강·초록·파랑·불투명도 네 값이다. */
export function drawIcon(size, colors, { rounded = false } = {}) {
  const step = CANVAS / size;
  // 가장자리는 한 점 너비에 걸쳐 부드럽게 넘어간다.
  const cover = (distance) => clamp(0.5 - distance / step);
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = (column + 0.5) * step;
      const y = (row + 0.5) * step;
      // 차례로 칠한다: 바탕, 해(책 위쪽만), 책, 두 장 사이의 골.
      const onSun = cover(Math.max(Math.hypot(x - SUN.x, y - SUN.y) - SUN.radius, sunFloorDistance(x, y)));
      const onBook = cover(Math.min(...PAGES.map((page) => polygonDistance(x, y, page))) - PAGE_EDGE);
      const onGutter = cover(rectDistance(x, y, GUTTER));
      const at = (row * size + column) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const withSun = colors.ground[channel] + (colors.sun[channel] - colors.ground[channel]) * onSun;
        const withBook = withSun + (colors.book[channel] - withSun) * onBook;
        pixels[at + channel] = Math.round(withBook + (colors.ground[channel] - withBook) * onGutter);
      }
      pixels[at + 3] = rounded ? Math.round(cover(boxDistance(x, y, CANVAS / 2, CANVAS / 2, ROUNDING)) * 255) : 255;
    }
  }
  return pixels;
}

/** 그린 점들을 PNG 파일로 묶는다. alpha가 false면 불투명도를 뺀다(앱스토어 아이콘은 투명하면 안 된다). */
export function toPng(pixels, size, { alpha }) {
  const channels = alpha ? 4 : 3;
  const rowLength = size * channels + 1; // 줄마다 맨 앞에 필터 번호 0
  const rows = Buffer.alloc(size * rowLength);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        rows[row * rowLength + 1 + column * channels + channel] = pixels[(row * size + column) * 4 + channel];
      }
    }
  }
  const chunk = (type, body) => {
    const typed = Buffer.concat([Buffer.from(type, "latin1"), body]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(zlib.crc32(typed));
    return Buffer.concat([length, typed, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("sRGB", Buffer.from([0])),
    chunk("IDAT", zlib.deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function main() {
  const colors = iconColors(await readFile(path.join(webDir, "src/app/globals.css"), "utf8"));
  await writeFile(path.join(webDir, ICON_SVG), iconSvg(colors));
  for (const { path: file, size, rounded } of ICON_FILES) {
    await writeFile(path.join(webDir, file), toPng(drawIcon(size, colors, { rounded }), size, { alpha: rounded }));
  }
  console.log(`아이콘 파일 ${ICON_FILES.length + 1}개를 만들었습니다. 바탕 ${hex(colors.ground)}, 책 ${hex(colors.book)}, 해 ${hex(colors.sun)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
