import assert from "node:assert/strict";
import test from "node:test";
import { createKeeper } from "../src/lib/keep.ts";

const RECORDS = "meslap-web:records";
const THEME = "theme";
const KEYS = [RECORDS, THEME];

/** 화면 쪽 저장소(localStorage)와 아이폰 보관함을 흉내 낸다. */
function setup({ local = {}, kept = {}, slowFirstWrite = false } = {}) {
  const here = new Map(Object.entries(local));
  const there = new Map(Object.entries(kept));
  const state = { broken: false, writes: 0 };
  const check = () => {
    if (state.broken) throw new Error("보관함 고장");
  };
  const keeper = createKeeper(
    { getItem: (key) => here.get(key) ?? null, setItem: (key, value) => void here.set(key, value) },
    {
      async get(key) {
        check();
        return there.get(key) ?? null;
      },
      async set(key, value) {
        check();
        // 먼저 보낸 것이 늦게 끝나는 경우를 만든다.
        if (slowFirstWrite && state.writes++ === 0) await new Promise((done) => setTimeout(done, 20));
        there.set(key, value);
      },
    },
    KEYS,
  );
  return { keeper, here, there, state };
}

test("화면 쪽에서 사라진 기록을 보관함에서 되살린다", async () => {
  const { keeper, here } = setup({ kept: { [RECORDS]: "형광펜 둘", [THEME]: "dark" } });

  assert.deepEqual(await keeper.start(), [RECORDS, THEME]);
  assert.equal(here.get(RECORDS), "형광펜 둘");
  assert.equal(here.get(THEME), "dark");
});

test("화면 쪽에 남아 있는 기록은 덮지 않고, 보관함을 거기에 맞춘다", async () => {
  const { keeper, here, there } = setup({ local: { [RECORDS]: "새 기록" }, kept: { [RECORDS]: "옛 기록" } });

  assert.deepEqual(await keeper.start(), []);
  assert.equal(here.get(RECORDS), "새 기록");
  assert.equal(there.get(RECORDS), "새 기록");
});

test("처음 연 앱에서는 되살릴 것도 보관할 것도 없다", async () => {
  const { keeper, here, there } = setup();

  assert.deepEqual(await keeper.start(), []);
  assert.equal(here.size, 0);
  assert.equal(there.size, 0);
});

test("기록이 바뀌면 보관함에도 적는다", async () => {
  const { keeper, here, there } = setup();
  await keeper.start();

  here.set(RECORDS, "형광펜 하나");
  await keeper.keep(RECORDS);

  assert.equal(there.get(RECORDS), "형광펜 하나");
});

test("연달아 바뀌면 마지막 기록이 보관함에 남는다", async () => {
  const { keeper, here, there } = setup({ slowFirstWrite: true });

  here.set(RECORDS, "첫 번째");
  const first = keeper.keep(RECORDS);
  here.set(RECORDS, "두 번째");
  const second = keeper.keep(RECORDS);
  await Promise.all([first, second]);

  assert.equal(there.get(RECORDS), "두 번째");
});

test("정해 둔 기록만 보관한다", async () => {
  const { keeper, there } = setup({ local: { 다른것: "값" } });
  await keeper.start();
  await keeper.keep("다른것");

  assert.equal(there.size, 0);
});

test("보관함이 고장 나도 멈추지 않고, 고쳐지면 다시 적는다", async () => {
  const { keeper, here, there, state } = setup({ local: { [RECORDS]: "기록" } });
  state.broken = true;

  assert.deepEqual(await keeper.start(), []);
  await keeper.keep(RECORDS);
  assert.equal(there.size, 0);

  state.broken = false;
  here.set(RECORDS, "고친 뒤의 기록");
  await keeper.keep(RECORDS);
  assert.equal(there.get(RECORDS), "고친 뒤의 기록");
});
