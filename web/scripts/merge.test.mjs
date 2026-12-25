import assert from "node:assert/strict";
import test from "node:test";
import { fromEntries, merge, toEntries } from "../src/lib/merge.ts";

const mark = (id, note = "", createdAt = 1) => ({ id, note, createdAt });
const place = (progress, at) => ({ slug: "a", progress, at });

test("처음 맞출 때 두 기기의 기록을 모두 남긴다", () => {
  const { merged, push } = merge({}, { "mark/1": mark("1") }, [{ key: "mark/2", data: mark("2") }]);
  assert.deepEqual(Object.keys(merged).sort(), ["mark/1", "mark/2"]);
  assert.deepEqual(push, [{ key: "mark/1", data: mark("1") }]);
});

test("한 기기에서 지운 기록은 다른 기기에서도 지워진다", () => {
  const base = { "mark/1": mark("1"), "mark/2": mark("2") };
  assert.deepEqual(merge(base, { "mark/2": mark("2") }, []), {
    merged: { "mark/2": mark("2") },
    push: [{ key: "mark/1", data: null }],
  });
  assert.deepEqual(merge(base, base, [{ key: "mark/1", data: null }]), {
    merged: { "mark/2": mark("2") },
    push: [],
  });
});

test("지운 것과 고친 것이 부딪치면 고친 것을 남긴다", () => {
  const base = { "mark/1": mark("1") };
  const edited = mark("1", "메모");
  assert.deepEqual(merge(base, {}, [{ key: "mark/1", data: edited }]), { merged: { "mark/1": edited }, push: [] });
  assert.deepEqual(merge(base, { "mark/1": edited }, [{ key: "mark/1", data: null }]), {
    merged: { "mark/1": edited },
    push: [{ key: "mark/1", data: edited }],
  });
});

test("읽던 곳은 더 최근에 읽은 기기를 따른다", () => {
  const base = { "place/a": place(0.1, 1) };
  const remote = [{ key: "place/a", data: place(0.9, 5) }];
  assert.equal(merge(base, { "place/a": place(0.3, 3) }, remote).merged["place/a"].progress, 0.9);
  const later = merge(base, { "place/a": place(0.3, 7) }, remote);
  assert.equal(later.merged["place/a"].progress, 0.3);
  assert.equal(later.push.length, 1);
});

test("항목 순서만 다른 기록은 바뀐 것으로 보지 않는다", () => {
  const remote = [{ key: "mark/1", data: { createdAt: 1, note: "", id: "1" } }];
  assert.deepEqual(merge({}, { "mark/1": mark("1") }, remote).push, []);
});

test("두 기기가 번갈아 맞추면 같은 기록이 된다", () => {
  const server = new Map();
  const device = (local) => ({ base: {}, local });
  const sync = (d) => {
    const { merged, push } = merge(d.base, d.local, [...server].map(([key, data]) => ({ key, data })));
    for (const { key, data } of push) server.set(key, data);
    d.base = merged;
    d.local = { ...merged };
  };
  const phone = device({ "mark/1": mark("1"), "finished/a/1": true });
  const tablet = device({ "mark/2": mark("2"), "finished/a/2": true });
  [phone, tablet, phone].forEach(sync);
  delete phone.local["mark/2"];
  tablet.local = { ...tablet.local, "mark/1": mark("1", "새 메모") };
  [phone, tablet, phone].forEach(sync);
  assert.deepEqual(phone.local, tablet.local);
  assert.deepEqual(phone.local, { "mark/1": mark("1", "새 메모"), "finished/a/1": true, "finished/a/2": true });
});

test("펼쳤다가 되돌려도 기록이 그대로다", () => {
  const a = { ...place(0.5, 9), slug: "a" };
  const local = {
    reading: { last: a, places: { b: { ...place(1, 2), slug: "b" }, a }, finished: { a: ["1", "2"] } },
    records: { marks: [mark("1", "", 1), mark("2", "", 2)], bookmarks: [mark("3")] },
  };
  assert.deepEqual(fromEntries(toEntries(local)), local);
});
