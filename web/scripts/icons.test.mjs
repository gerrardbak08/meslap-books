import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import zlib from "node:zlib";
import manifest from "../src/app/manifest.ts";
import { ICON_FILES, ICON_SVG, drawIcon, iconColors, iconSvg } from "./make-icons.mjs";

// 홈 화면 아이콘 "책을 열면 빛": 먹색 바탕에 펼친 흰 책, 책 위로 반쯤 떠오른 금색 해.
// 바탕과 책은 앱의 밝은 화면 색(globals.css의 글자색과 바탕색)을 그대로 쓰고, 해의 금색만 아이콘용 색(--icon-sun)이다.
const web = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, web));

/** 그림 파일을 읽어 점 하나하나의 색을 돌려준다(8비트 RGB, RGBA만). */
function readPng(path) {
  const file = read(path);
  assert.equal(file.subarray(1, 4).toString("latin1"), "PNG", `${path}: PNG 파일이 아니다`);
  let width = 0;
  let height = 0;
  let channels = 0;
  const packed = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.subarray(at + 4, at + 8).toString("latin1");
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      assert.equal(body[8], 8, `${path}: 8비트 그림이어야 한다`);
      assert.ok(body[9] === 2 || body[9] === 6, `${path}: RGB나 RGBA여야 한다`);
      assert.equal(body[12], 0, `${path}: 인터레이스가 없어야 한다`);
      channels = body[9] === 6 ? 4 : 3;
    }
    if (type === "IDAT") packed.push(body);
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(packed));
  const stride = width * channels;
  const data = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const value = raw[y * (stride + 1) + 1 + i];
      const left = i >= channels ? data[y * stride + i - channels] : 0;
      const up = y > 0 ? data[(y - 1) * stride + i] : 0;
      const corner = y > 0 && i >= channels ? data[(y - 1) * stride + i - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[y * stride + i] = (value + guess) & 255;
    }
  }
  const at = (x, y) => [...data.subarray((y * width + x) * channels, (y * width + x) * channels + channels)];
  return { width, height, channels, data, at };
}

/** globals.css의 밝은 화면 색(oklch)을 그림 파일에 적히는 색(sRGB 0~255)으로 바꾼다. */
function token(name) {
  const css = read("src/app/globals.css").toString();
  const light = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
  const found = light.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`));
  assert.ok(found, `밝은 화면에 --${name} 색이 없다`);
  const [L, C, h] = found.slice(1).map(Number);
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((linear) => {
    const v = Math.min(1, Math.max(0, linear));
    return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
  });
}
const hex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");

const ground = token("foreground");
const book = token("background");
const sun = token("icon-sun");

// 네모를 가득 채우는 그림: 기기가 모서리를 스스로 깎는다.
const full = [
  ["ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", 1024],
  ["src/app/apple-icon.png", 180],
  ["public/icon-192-maskable.png", 192],
  ["public/icon-512-maskable.png", 512],
];
// 모서리를 미리 둥글게 깎아 둔 그림: 브라우저가 그대로 보여 준다.
const rounded = [
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
];

test("아이콘의 바탕은 앱의 글자색(먹색), 펼친 책은 흰색, 해는 금색이다", () => {
  for (const [path, size] of [...full, ...rounded]) {
    const png = readPng(path);
    assert.deepEqual([png.width, png.height], [size, size], `${path}의 크기`);
    const at = (x, y) => png.at(Math.floor((x / 1024) * size), Math.floor((y / 1024) * size)).slice(0, 3);
    assert.deepEqual(at(512, 900), ground, `${path}: 책 아래쪽 바탕`);
    assert.deepEqual(at(512, 230), ground, `${path}: 해 위쪽 바탕`);
    assert.deepEqual(at(512, 330), sun, `${path}: 해`);
    assert.deepEqual(at(350, 580), book, `${path}: 책의 왼쪽 장`);
    assert.deepEqual(at(674, 580), book, `${path}: 책의 오른쪽 장`);
  }
});

test("해는 책 위로 반만 보이고, 두 장 사이에는 바탕색 골이 있다", () => {
  for (const [path, size] of [...full, ...rounded]) {
    const png = readPng(path);
    const at = (x, y) => png.at(Math.floor((x / 1024) * size), Math.floor((y / 1024) * size)).slice(0, 3);
    // 해의 아래쪽 절반이 있을 자리에는 책이 있다.
    assert.deepEqual(at(452, 560), book, `${path}: 해 아래쪽 자리의 책`);
    assert.deepEqual(at(512, 640), ground, `${path}: 두 장 사이의 골`);
  }
});

// 해와 두 장은 서로 닿지 않는 세 조각이다. 조각 사이의 틈은 좁아서 큰 그림에서만 점으로 짚어 본다.
test("해와 책은 닿지 않고 사이에 바탕색 틈이 있다", () => {
  for (const [path, size] of [...full, ...rounded].filter(([, size]) => size >= 512)) {
    const png = readPng(path);
    const at = (x, y) => png.at(Math.floor((x / 1024) * size), Math.floor((y / 1024) * size)).slice(0, 3);
    for (const x of [420, 604]) {
      assert.deepEqual(at(x, 478), sun, `${path}: 틈 위쪽의 해 (${x})`);
      assert.deepEqual(at(x, 494), ground, `${path}: 해와 책 사이의 틈 (${x})`);
      assert.deepEqual(at(x, 510), book, `${path}: 틈 아래쪽의 책 (${x})`);
    }
    // 책등 바로 위: 해는 책에 닿기 전에 끝난다.
    assert.deepEqual(at(512, 508), sun, `${path}: 책등 위의 해`);
    assert.deepEqual(at(512, 524), ground, `${path}: 책등과 해 사이의 틈`);
    // 두 장은 책등 맨 위에서도 이어지지 않는다.
    assert.deepEqual(at(512, 545), ground, `${path}: 책등 맨 위의 골`);
  }
});

test("기기가 모서리를 깎는 아이콘은 네모를 가득 채우고 투명한 곳이 없다", () => {
  for (const [path] of full) assert.equal(readPng(path).channels, 3, `${path}에 투명도가 들어 있다`);
});

test("브라우저가 그대로 보여 주는 아이콘은 네 귀퉁이가 비어 있다", () => {
  for (const [path, size] of rounded) {
    const png = readPng(path);
    assert.equal(png.channels, 4, `${path}에 투명도가 없다`);
    for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
      assert.equal(png.at(x, y)[3], 0, `${path}의 귀퉁이 (${x}, ${y})`);
    }
    assert.equal(png.at(size / 2, size / 2)[3], 255, `${path}의 한가운데`);
  }
});

test("가릴 수 있는 아이콘은 그림이 가운데 안전 영역(지름 80%) 안에 있다", () => {
  for (const [path, size] of full.filter(([name]) => name.includes("maskable"))) {
    const png = readPng(path);
    let outside = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const far = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size * 0.4;
        if (far && hex(png.at(x, y)) !== hex(ground)) outside += 1;
      }
    }
    assert.equal(outside, 0, `${path}: 안전 영역 밖에 그림이 ${outside}점 있다`);
  }
});

test("주소창 아이콘(icon.svg)은 그라디언트 없이 같은 세 가지 색만 쓴다", () => {
  const svg = read("src/app/icon.svg").toString();
  assert.doesNotMatch(svg, /gradient/i);
  const used = [...new Set(svg.match(/#[0-9a-f]{6}\b/gi).map((c) => c.toLowerCase()))].sort();
  assert.deepEqual(used, [hex(ground), hex(book), hex(sun)].sort());
});

test("아이콘 파일은 모두 만드는 도구(make-icons)가 그린 그림 그대로다", () => {
  const colors = iconColors(read("src/app/globals.css").toString());
  assert.equal(read(ICON_SVG).toString(), iconSvg(colors), `${ICON_SVG}: npm run make-icons로 다시 만든다`);
  for (const { path, size, rounded } of ICON_FILES) {
    const png = readPng(path);
    assert.deepEqual([png.width, png.height, png.channels], [size, size, rounded ? 4 : 3], `${path}의 크기와 투명도`);
    const drawn = drawIcon(size, colors, { rounded });
    let different = 0;
    for (let point = 0; point < size * size; point += 1) {
      for (let channel = 0; channel < png.channels; channel += 1) {
        if (png.data[point * png.channels + channel] !== drawn[point * 4 + channel]) {
          different += 1;
          break;
        }
      }
    }
    assert.equal(different, 0, `${path}: ${different}점이 다르다. npm run make-icons로 다시 만든다`);
  }
});

test("홈 화면에 추가할 때 쓰는 아이콘은 모두 만드는 도구가 만든 파일이다", () => {
  const made = ICON_FILES.map(({ path }) => path);
  for (const { src, sizes } of manifest().icons) {
    const file = ICON_FILES.find(({ path }) => path === `public${src}`);
    assert.ok(file, `${src}은 make-icons가 만들지 않는다 (만드는 파일: ${made.join(", ")})`);
    assert.equal(sizes, `${file.size}x${file.size}`, `${src}의 크기`);
  }
});
