import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  backfillPrices,
  summarizeBackfill,
  type BackfillReport,
} from "@/lib/jobs/backfill-prices";
import {
  countBars,
  getBars,
  getLastFullRefetch,
  isSymbolMarkedNotFound,
  upsertBars,
} from "@/lib/db/repositories/price-bars";
import { getPriceHealth } from "@/lib/portfolio/price-data";
import {
  PriceAuthError,
  PriceNotFoundError,
  PriceRateLimitError,
  type DailyBarsResult,
  type PriceProvider,
} from "@/lib/providers/price-provider";
import { addDays, addYears } from "@/lib/iso-date";
import { makeBars, useMemoryDb, weekdayDates } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T08:00:00.000Z");
const TODAY = "2026-12-09";
const noSleep = async () => {};

interface Call {
  symbol: string;
  from: string;
}

/** provider ปลอม: คืนแท่งวันทำการตั้งแต่ from ถึง 2026-12-08 ตาม handler ที่กำหนด */
function fakeProvider(
  behavior: (symbol: string, from: string, callIndex: number) => DailyBarsResult | Error = (symbol, from) => ({
    bars: barsFrom(symbol, from),
    rejected: 0,
  }),
) {
  const calls: Call[] = [];
  const provider: PriceProvider = {
    id: "fake",
    label: "Fake",
    isConfigured: () => true,
    requestDelayMs: 0,
    async fetchDailyBars(symbol, from) {
      calls.push({ symbol, from });
      const outcome = behavior(symbol, from, calls.length - 1);
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
  };
  return { provider, calls };
}

function barsFrom(symbol: string, from: string, endDate = "2026-12-08") {
  return makeBars({ symbol, count: 800, endDate }).filter((bar) => bar.date >= from);
}

function statusOf(report: BackfillReport, symbol: string) {
  return report.results.find((result) => result.symbol === symbol)?.status;
}

beforeEach(() => {
  useMemoryDb();
});

test("ครั้งแรกย้อนหลัง 2 ปี มีอย่างน้อย ~400 แท่ง และรันซ้ำแล้วจำนวนแถวไม่เพิ่ม", async () => {
  const { provider, calls } = fakeProvider();

  const first = await backfillPrices(["NVDA"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(calls[0].from, addYears(TODAY, -2));
  assert.equal(first.results[0].mode, "initial");
  const afterFirst = countBars("NVDA");
  assert.ok(afterFirst >= 400, `ได้ ${afterFirst} แท่ง`);
  assert.equal(first.results[0].added, afterFirst);
  assert.ok(getLastFullRefetch("NVDA"));

  const second = await backfillPrices(["NVDA"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(second.results[0].mode, "incremental");
  assert.equal(second.results[0].added, 0);
  assert.equal(countBars("NVDA"), afterFirst);
});

test("ครั้งถัดไปดึงต่อจากแท่งล่าสุดถอยหลัง 5 วัน", async () => {
  upsertBars(makeBars({ symbol: "VOO", count: 300, endDate: "2026-12-03" }));
  // ตั้งว่า refetch เต็มชุดไปแล้ววันนี้ จึงเป็นโหมดต่อเนื่อง
  const { provider, calls } = fakeProvider();
  const setup = await backfillPrices(["VOO"], 2, { provider, now: NOW, sleep: noSleep, forceFull: true });
  assert.equal(setup.results[0].mode, "full");
  calls.length = 0;

  const report = await backfillPrices(["VOO"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(report.results[0].mode, "incremental");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].from, addDays("2026-12-08", -5));
});

test("adjusted ถูกปรับย้อนหลัง (ปันผล/split) ทำให้ refetch เต็มชุดอัตโนมัติ", async () => {
  const stable = fakeProvider();
  await backfillPrices(["AAPL"], 2, { provider: stable.provider, now: NOW, sleep: noSleep });
  const before = getBars("AAPL");

  // วันถัดมา ผู้ให้ข้อมูลส่งราคา adjusted ใหม่ที่ถูกคูณ 0.98 ทั้งชุด (มีปันผลเกิดขึ้น)
  const adjusted = fakeProvider((symbol, from) => ({
    bars: barsFrom(symbol, from).map((bar) => ({
      ...bar,
      adjOpen: bar.adjOpen * 0.98,
      adjHigh: bar.adjHigh * 0.98,
      adjLow: bar.adjLow * 0.98,
      adjClose: bar.adjClose * 0.98,
    })),
    rejected: 0,
  }));
  const next = new Date("2026-12-10T08:00:00.000Z");
  const report = await backfillPrices(["AAPL"], 2, { provider: adjusted.provider, now: next, sleep: noSleep });

  assert.equal(report.results[0].mode, "full_adjustment_changed");
  assert.equal(adjusted.calls.length, 2);
  assert.equal(adjusted.calls[1].from, before[0].date, "ต้องดึงเต็มชุดตั้งแต่แท่งแรกที่เก็บไว้");

  const after = getBars("AAPL");
  assert.equal(after.length, before.length);
  assert.ok(Math.abs(after[0].adjClose / before[0].adjClose - 0.98) < 1e-9);
  // ไม่มีรอยต่อ: ทุกแท่งใช้ชุด adjusted เดียวกัน
  for (let index = 1; index < after.length; index += 1) {
    const step = after[index].adjClose / after[index].close;
    assert.ok(Math.abs(step - 0.98) < 1e-9);
  }
});

test("ครบ 30 วันแล้ว refetch เต็มชุดแม้ adjusted ไม่เปลี่ยน", async () => {
  const { provider } = fakeProvider();
  await backfillPrices(["MSFT"], 2, { provider, now: NOW, sleep: noSleep });

  const soon = await backfillPrices(["MSFT"], 2, { provider, now: new Date("2026-12-20T08:00:00Z"), sleep: noSleep });
  assert.equal(soon.results[0].mode, "incremental");

  const later = await backfillPrices(["MSFT"], 2, { provider, now: new Date("2027-01-09T08:00:00Z"), sleep: noSleep });
  assert.equal(later.results[0].mode, "full");
});

test("refetch เต็มชุดไม่ตัดประวัติที่เก่ากว่าหน้าต่าง 2 ปี", async () => {
  const dates = weekdayDates(900, "2026-12-08");
  const oldest = dates[0];
  assert.ok(oldest < addYears(TODAY, -2));
  upsertBars(makeBars({ symbol: "KO", count: 900, endDate: "2026-12-08" }));

  const { provider, calls } = fakeProvider();
  await backfillPrices(["KO"], 2, { provider, now: NOW, sleep: noSleep });

  assert.equal(calls[0].from, oldest);
});

test("rate limit หยุดทั้งชุด รายงานตัวที่ยังไม่ได้ทำ และรันซ้ำแล้วทำต่อจากตัวที่ค้าง", async () => {
  let limited = true;
  const { provider, calls } = fakeProvider((symbol, from) =>
    limited && symbol === "BBB"
      ? new PriceRateLimitError("Fake", "50/hour")
      : { bars: barsFrom(symbol, from), rejected: 0 },
  );

  const first = await backfillPrices(["AAA", "BBB", "CCC", "DDD"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(first.stopped?.reason, "rate_limit");
  assert.equal(first.stopped?.symbol, "BBB");
  assert.deepEqual(
    first.results.map((result) => `${result.symbol}:${result.status}`),
    ["AAA:ok", "BBB:rate_limited", "CCC:not_attempted", "DDD:not_attempted"],
  );
  assert.equal(calls.length, 2, "ห้ามยิงต่อหลังชน limit");
  assert.equal(summarizeBackfill(first).status, "failed");
  assert.match(summarizeBackfill(first).detail, /rate limit/);

  limited = false;
  calls.length = 0;
  const second = await backfillPrices(["AAA", "BBB", "CCC", "DDD"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(second.stopped, null);
  // ตัวที่ยังไม่มีข้อมูลต้องมาก่อน AAA ที่มีข้อมูลแล้ว
  assert.equal(calls.at(-1)?.symbol, "AAA");
  assert.equal(summarizeBackfill(second).status, "ok");
  for (const symbol of ["AAA", "BBB", "CCC", "DDD"]) assert.ok(countBars(symbol) >= 400);
});

test("symbol หาไม่เจอหรือล้มเหลวตัวเดียวไม่ทำให้ตัวอื่นล้ม", async () => {
  const { provider } = fakeProvider((symbol, from) => {
    if (symbol === "ZZZZ") return new PriceNotFoundError("Fake", symbol);
    if (symbol === "BOOM") return new Error("network down");
    return { bars: barsFrom(symbol, from), rejected: 0 };
  });

  const report = await backfillPrices(["AAPL", "ZZZZ", "BOOM", "NVDA"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(report.stopped, null);
  assert.equal(statusOf(report, "AAPL"), "ok");
  assert.equal(statusOf(report, "NVDA"), "ok");
  assert.equal(statusOf(report, "ZZZZ"), "not_found");
  assert.equal(statusOf(report, "BOOM"), "failed");
  assert.ok(isSymbolMarkedNotFound("ZZZZ"));

  const health = getPriceHealth(["ZZZZ", "AAPL"], TODAY);
  assert.equal(health.find((item) => item.symbol === "ZZZZ")?.status, "not_found");
  assert.equal(health.find((item) => item.symbol === "AAPL")?.status, "ok");

  const summary = summarizeBackfill(report);
  assert.equal(summary.status, "ok");
  assert.match(summary.detail, /ZZZZ/);
  assert.match(summary.detail, /BOOM/);
});

test("API key ผิด (401/403) หยุดทั้งชุดทันที", async () => {
  const { provider, calls } = fakeProvider(() => new PriceAuthError("Fake", 401));
  const report = await backfillPrices(["AAA", "BBB"], 2, { provider, now: NOW, sleep: noSleep });

  assert.equal(report.stopped?.reason, "auth");
  assert.equal(calls.length, 1);
  assert.equal(statusOf(report, "BBB"), "not_attempted");
});

test("ยังไม่ตั้ง key = ไม่ยิง request และรายงานว่ายังไม่ได้ตั้งค่า", async () => {
  const { provider, calls } = fakeProvider();
  provider.isConfigured = () => false;

  const report = await backfillPrices(["AAA"], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(report.stopped?.reason, "not_configured");
  assert.equal(calls.length, 0);
});

test("หน่วงระหว่าง symbol ตามที่ตั้ง แต่ไม่หน่วงหลังตัวสุดท้าย", async () => {
  const { provider } = fakeProvider();
  const delays: number[] = [];

  await backfillPrices(["AAA", "BBB", "CCC"], 2, {
    provider,
    now: NOW,
    delayMs: 1500,
    sleep: async (ms) => {
      delays.push(ms);
    },
  });
  assert.deepEqual(delays, [1500, 1500]);
});

test("ผู้ให้ข้อมูลส่งว่างกลับมา = no_data ไม่เขียนอะไรและไม่ตั้งสถานะ refetch", async () => {
  const { provider } = fakeProvider(() => ({ bars: [], rejected: 0 }));
  const report = await backfillPrices(["NEWCO"], 2, { provider, now: NOW, sleep: noSleep });

  assert.equal(statusOf(report, "NEWCO"), "no_data");
  assert.equal(countBars("NEWCO"), 0);
  assert.equal(getLastFullRefetch("NEWCO"), null);
});

test("symbol ซ้ำและตัวพิมพ์เล็กถูกรวมเป็นตัวเดียว", async () => {
  const { provider, calls } = fakeProvider();
  await backfillPrices(["nvda", "NVDA", " Nvda "], 2, { provider, now: NOW, sleep: noSleep });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].symbol, "NVDA");
});
