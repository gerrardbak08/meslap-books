import assert from "node:assert/strict";
import test from "node:test";
import { fileFor } from "./app-routes.mjs";

const files = new Set(["/index.html", "/404.html", "/search.html", "/books/prayer.html", "/books/prayer/3.html"]);
const has = (file) => files.has(file);

test("주소에 맞는 화면 파일을 고른다", () => {
  assert.equal(fileFor("/", has), "/index.html");
  assert.equal(fileFor("/search", has), "/search.html");
  assert.equal(fileFor("/books/prayer", has), "/books/prayer.html");
  assert.equal(fileFor("/books/prayer/3", has), "/books/prayer/3.html");
});

test("끝에 빗금이 붙어도 같은 화면이다", () => {
  assert.equal(fileFor("/books/prayer/", has), "/books/prayer.html");
});

test("확장자가 있는 파일은 그대로 준다", () => {
  assert.equal(fileFor("/books/prayer/3.txt", has), "/books/prayer/3.txt");
  assert.equal(fileFor("/_next/static/chunks/main-1a2b.js", has), "/_next/static/chunks/main-1a2b.js");
});

test("없는 주소는 안내 화면으로 보낸다", () => {
  assert.equal(fileFor("/books/none", has), "/404.html");
  assert.equal(fileFor("/books/prayer/999", has), "/404.html");
});
