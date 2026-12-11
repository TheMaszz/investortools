import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  countBars,
  firstBarDate,
  getBars,
  lastBarDate,
  upsertBars,
} from "@/lib/db/repositories/price-bars";
import { getDb } from "@/lib/db/client";
import { makeBars, useMemoryDb } from "@/lib/testing/fixtures";

beforeEach(() => {
  useMemoryDb();
});

test("upsert ซ้ำชุดเดิมแล้วจำนวนแถวไม่เพิ่ม", () => {
  const bars = makeBars({ count: 30, endDate: "2026-12-04" });

  upsertBars(bars);
  assert.equal(countBars("TEST"), 30);

  upsertBars(bars);
  upsertBars(bars.slice(10));
  assert.equal(countBars("TEST"), 30);
});

test("upsert ทับค่าเดิมของวันเดียวกัน (INSERT OR REPLACE)", () => {
  const [bar] = makeBars({ count: 1, endDate: "2026-12-04" });
  upsertBars([bar]);
  upsertBars([{ ...bar, adjClose: bar.adjClose * 0.99, close: bar.close }]);

  const [stored] = getBars("TEST");
  assert.equal(countBars("TEST"), 1);
  assert.equal(stored.adjClose, bar.adjClose * 0.99);
  assert.equal(stored.close, bar.close);
});

test("getBars คืนเรียงเก่าไปใหม่ รองรับ limit และ from", () => {
  const bars = makeBars({ count: 20, endDate: "2026-12-04" });
  upsertBars([...bars].reverse());

  const all = getBars("test");
  assert.deepEqual(
    all.map((bar) => bar.date),
    bars.map((bar) => bar.date),
  );

  const latestFive = getBars("TEST", { limit: 5 });
  assert.deepEqual(
    latestFive.map((bar) => bar.date),
    bars.slice(-5).map((bar) => bar.date),
  );

  const from = bars[15].date;
  assert.deepEqual(
    getBars("TEST", { from }).map((bar) => bar.date),
    bars.slice(15).map((bar) => bar.date),
  );
});

test("lastBarDate / firstBarDate แยกตาม symbol และคืน null เมื่อไม่มีข้อมูล", () => {
  upsertBars(makeBars({ symbol: "AAA", count: 5, endDate: "2026-12-04" }));
  upsertBars(makeBars({ symbol: "BBB", count: 5, endDate: "2026-11-27" }));

  assert.equal(lastBarDate("AAA"), "2026-12-04");
  assert.equal(lastBarDate("BBB"), "2026-11-27");
  assert.equal(firstBarDate("AAA"), "2026-11-30");
  assert.equal(lastBarDate("NONE"), null);
  assert.equal(firstBarDate("NONE"), null);
  assert.deepEqual(getBars("NONE"), []);
});

test("schema มี index (symbol, bar_date DESC) และ primary key ตามที่กำหนด", () => {
  const db = getDb();
  const indexes = db.prepare("PRAGMA index_list('price_bars')").all() as { name: string }[];
  assert.ok(indexes.some((index) => index.name === "idx_price_bars_symbol_date"));

  const keyColumns = (db.prepare("PRAGMA table_info('price_bars')").all() as { name: string; pk: number }[])
    .filter((column) => column.pk > 0)
    .sort((a, b) => a.pk - b.pk)
    .map((column) => column.name);
  assert.deepEqual(keyColumns, ["symbol", "bar_date"]);
});
