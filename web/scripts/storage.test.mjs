import assert from "node:assert/strict";
import test from "node:test";

// 브라우저의 window와 localStorage를 흉내 낸다. 저장소 코드가 불려 올 때부터 쓰므로 먼저 만들어 둔다.
const items = new Map();
globalThis.window = new EventTarget();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, String(value)) },
});
const { STORE_KEYS, onSave, recordsStore, settingsStore } = await import("../src/lib/storage.ts");

const RECORDS = "meslap-web:records";
const SETTINGS = "meslap-web:settings";
const mark = {
  slug: "prayer",
  articleId: "1",
  bookTitle: "기도",
  title: "첫 글",
  id: "m1",
  color: "yellow",
  segments: [{ unit: "u1", start: 0, end: 3 }],
  text: "말씀",
  note: "",
  createdAt: 1,
};
/** 다른 창이나 앱 틀이 저장소를 바꿨을 때 브라우저가 보내는 알림 */
const changedOutside = (key) => window.dispatchEvent(Object.assign(new Event("storage"), { key }));

test("기록을 바꾸면 어느 기록이 바뀌었는지 알린다", () => {
  const seen = [];
  const stop = onSave((key) => seen.push(key));

  settingsStore.update((settings) => ({ ...settings, size: 3 }));
  assert.deepEqual(seen, [SETTINGS]);
  assert.equal(JSON.parse(items.get(SETTINGS)).size, 3);

  stop();
  settingsStore.update((settings) => ({ ...settings, size: 2 }));
  assert.deepEqual(seen, [SETTINGS]);
});

test("값이 그대로면 알리지 않는다", () => {
  const seen = [];
  const stop = onSave((key) => seen.push(key));

  settingsStore.update((settings) => settings);

  stop();
  assert.deepEqual(seen, []);
});

test("밖에서 저장소가 바뀌면, 화면이 보고 있지 않던 기록도 다시 읽는다", () => {
  assert.equal(recordsStore.get().marks.length, 0);

  items.set(RECORDS, JSON.stringify({ marks: [mark], bookmarks: [] }));
  changedOutside(RECORDS);

  assert.equal(recordsStore.get().marks.length, 1);
});

test("밖에서 되살린 기록에 이어서 적는다", () => {
  items.set(RECORDS, JSON.stringify({ marks: [mark], bookmarks: [] }));
  changedOutside(RECORDS);

  recordsStore.update((current) => ({ ...current, marks: [...current.marks, { ...mark, id: "m2" }] }));

  assert.deepEqual(JSON.parse(items.get(RECORDS)).marks.map(({ id }) => id), ["m1", "m2"]);
});

test("읽기 기록, 형광펜과 책갈피, 설정이 보관할 기록에 들어 있다", () => {
  for (const key of [RECORDS, "meslap-web:reading", SETTINGS]) assert.ok(STORE_KEYS.includes(key), key);
});
