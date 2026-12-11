import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { getBars, upsertBars } from "@/lib/db/repositories/price-bars";
import { createSignal, listSignalJournal } from "@/lib/db/repositories/signals";
import { summarizeOutcomes, trackOutcomes } from "@/lib/jobs/outcomes";
import type { SignalData } from "@/lib/domain/types";
import { makeBars, useMemoryDb } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T08:00:00Z");

function dataAsOf(priceBarDate: string): SignalData {
  return {
    version: 1,
    layers: {
      fundamentals: { status: "ok", missing: [] },
      valuation: { status: "ok", missing: [] },
      news: { status: "ok", missing: [] },
      technical: { status: "ok", missing: [] },
    },
    coverage: 1,
    total: 70,
    dataAsOf: { priceBarDate, quoteAt: null, fundamentalsPeriodEnd: null, fundamentalsAccession: null, newsLatestAt: null },
    inputHash: "x",
    reasons: [],
  };
}

function seedSignal(symbol: string, barDate: string, action: "buy" | "sell" = "buy") {
  return createSignal({
    symbol,
    asOf: `${barDate}T23:00:00.000Z`,
    action,
    confidence: 75,
    scores: { fundamentals: 60, valuation: 60, news: 60, technical: 60 },
    entryReasons: [],
    riskReasons: [],
    data: dataAsOf(barDate),
  });
}

beforeEach(() => {
  useMemoryDb();
});

test("บันทึกผล 30 วันเมื่อครบกำหนด เทียบ SPY ช่วงเดียวกัน ใช้ adjusted close", () => {
  // หุ้นขึ้นวันละ 0.4 ส่วน SPY ขึ้นช้ากว่า; adjusted ของหุ้นต่างจากราคาดิบ (มีปันผล)
  upsertBars(
    makeBars({ symbol: "TEST", count: 120, endDate: "2026-12-08", close: (i) => 100 + i * 0.4, adjFactor: (i) => 0.9 + i * 0.0008 }),
  );
  upsertBars(makeBars({ symbol: "SPY", count: 120, endDate: "2026-12-08", close: (i) => 400 + i * 0.5 }));

  const signal = seedSignal("TEST", "2026-10-01");
  const report = trackOutcomes(NOW);

  assert.equal(report.created, 1, "ครบ 30 วัน (2026-10-31) แต่ 90 วัน (2026-12-30) ยังไม่ครบ");
  assert.equal(report.notDue, 1);

    const outcome = listSignalJournal(5)[0].outcomes[0];
  assert.equal(outcome.signalId, signal.id);
  assert.equal(outcome.horizonDays, 30);
  assert.equal(outcome.startDate, "2026-10-01");
  // เป้าหมายคือ 2026-10-31 (วันเสาร์) จึงใช้แท่งแรกหลังจากนั้นคือจันทร์ 2026-11-02
  assert.equal(outcome.endDate, "2026-11-02");

  const stock = getBars("TEST");
  const spy = getBars("SPY");
  const at = (bars: typeof stock, date: string) => bars.find((bar) => bar.date === date)!;
  const expectedReturn = (at(stock, "2026-11-02").adjClose / at(stock, "2026-10-01").adjClose - 1) * 100;
  const expectedBench = (at(spy, "2026-11-02").adjClose / at(spy, "2026-10-01").adjClose - 1) * 100;

  assert.ok(Math.abs(outcome.returnPct - expectedReturn) < 1e-9);
  assert.equal(outcome.price, at(stock, "2026-11-02").close, "price เป็นราคาดิบ ไว้แสดงผล");
  assert.ok(outcome.benchmarkReturnPct != null);
  assert.ok(Math.abs(outcome.benchmarkReturnPct - expectedBench) < 1e-9);
  const rawReturn = (at(stock, "2026-11-02").close / at(stock, "2026-10-01").close - 1) * 100;
  assert.ok(Math.abs(outcome.returnPct - rawReturn) > 0.1, "ต้องต่างจากผลตอบแทนราคาดิบ เพราะใช้ adjusted");
});
test("รันซ้ำไม่สร้างผลซ้ำ และสัญญาณที่ครบ 90 วันถูกบันทึกครบสองจุด", () => {
  upsertBars(makeBars({ symbol: "TEST", count: 260, endDate: "2026-12-08" }));
  upsertBars(makeBars({ symbol: "SPY", count: 260, endDate: "2026-12-08", close: (i) => 400 + i * 0.5 }));
  seedSignal("TEST", "2026-08-03");

  const first = trackOutcomes(NOW);
  assert.equal(first.created, 2);
  const second = trackOutcomes(NOW);
  assert.equal(second.created, 0);
  assert.equal(second.notDue, 0);
  assert.equal(listSignalJournal(5)[0].outcomes.length, 2);
});

test("ไม่มีราคา SPY ในช่วงนั้น: ไม่บันทึกผลที่เทียบตลาดไม่ได้ แล้วรายงาน", () => {
  upsertBars(makeBars({ symbol: "TEST", count: 120, endDate: "2026-12-08" }));
  seedSignal("TEST", "2026-10-01");

  const report = trackOutcomes(NOW);
  assert.equal(report.created, 0);
  assert.equal(report.noBenchmarkData, 1);
  assert.match(summarizeOutcomes(report).detail, /ขาดราคา SPY 1/);
  assert.equal(listSignalJournal(5)[0].outcomes.length, 0);

  // เมื่อมี SPY แล้วรอบถัดไปทำต่อได้เอง
  upsertBars(makeBars({ symbol: "SPY", count: 120, endDate: "2026-12-08" }));
  assert.equal(trackOutcomes(NOW).created, 1);
});

test("หุ้นไม่มีราคาครอบคลุมช่วงนั้น: รายงานว่าขาดราคา ไม่เดา", () => {
  upsertBars(makeBars({ symbol: "SPY", count: 120, endDate: "2026-12-08" }));
  seedSignal("TEST", "2026-10-01");
  const report = trackOutcomes(NOW);
  assert.equal(report.created, 0);
  assert.equal(report.noPriceData, 1);
});

test("สัญญาณเดียวมีปัญหาไม่ทำให้ตัวอื่นล้ม", () => {
  upsertBars(makeBars({ symbol: "GOOD", count: 120, endDate: "2026-12-08" }));
  upsertBars(makeBars({ symbol: "SPY", count: 120, endDate: "2026-12-08" }));
  seedSignal("BAD", "2026-10-01");
  seedSignal("GOOD", "2026-10-01");

  const report = trackOutcomes(NOW);
  assert.equal(report.created, 1);
  assert.equal(report.noPriceData, 1);
});

test("สัญญาณเก่าที่ไม่มี data ใช้วันที่ของ as_of เป็นจุดเริ่ม", () => {
  upsertBars(makeBars({ symbol: "OLD", count: 120, endDate: "2026-12-08" }));
  upsertBars(makeBars({ symbol: "SPY", count: 120, endDate: "2026-12-08" }));
  createSignal({
    symbol: "OLD",
    asOf: "2026-10-01T05:00:00.000Z",
    action: "hold",
    confidence: 60,
    scores: { fundamentals: 50, valuation: 50, news: 50, technical: 50 },
    entryReasons: [],
    riskReasons: [],
  });
  assert.equal(trackOutcomes(NOW).created, 1);
});
