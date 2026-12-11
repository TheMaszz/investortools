import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { getDb } from "@/lib/db/client";
import { setCachedFundamentals } from "@/lib/db/repositories/fundamentals-cache";
import { createHolding } from "@/lib/db/repositories/holdings";
import { insertNews, newsForSymbol, updateNewsAnalysis } from "@/lib/db/repositories/news";
import { upsertBars } from "@/lib/db/repositories/price-bars";
import { upsertQuote } from "@/lib/db/repositories/quotes";
import { createSignal, findSignalOnDate, listRecentSignals } from "@/lib/db/repositories/signals";
import { extractSecMetrics } from "@/lib/analysis/sec-facts";
import { generateSignals, summarizeSignals } from "@/lib/jobs/signals";
import { parseCompanyFacts } from "@/lib/providers/sec-edgar";
import { makeBars, useMemoryDb } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T01:00:00Z");

const metrics = extractSecMetrics(
  parseCompanyFacts(
    JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/analysis/fixtures/nvda-companyfacts.json"), "utf8")),
  ),
  "0001045810",
  NOW,
);

function seedNews(symbol: string, headline: string, sentiment: number) {
  insertNews({
    symbol,
    publishedAt: "2026-12-07T12:00:00.000Z",
    source: "Reuters",
    headline,
    summary: "",
    url: `https://news.example.com/${encodeURIComponent(headline)}`,
  });
  const item = newsForSymbol(symbol, 50).find((news) => news.headline === headline)!;
  updateNewsAnalysis(item.id, {
    sentiment,
    importance: 4,
    tags: [],
    summary: `สรุป ${headline}`,
    reasons: [],
    model: "test-model",
  });
}

function seedFull(symbol: string) {
  upsertBars(makeBars({ symbol, count: 300, endDate: "2026-12-08", close: (i) => 100 + i * 0.4 }));
  upsertQuote({ symbol, asOf: "2026-12-09T00:30:00.000Z", price: 219.6 });
  setCachedFundamentals(symbol, {
    fetchedAt: NOW.toISOString(),
    cik: "0001045810",
    metrics,
    unavailable: null,
  });
  seedNews(symbol, `${symbol} ข่าว 1`, 0.8);
  seedNews(symbol, `${symbol} ข่าว 2`, 0.7);
  seedNews(symbol, `${symbol} ข่าว 3`, 0.6);
}

function signalCount() {
  return (getDb().prepare("SELECT COUNT(*) AS n FROM signals").get() as { n: number }).n;
}

beforeEach(() => {
  useMemoryDb();
});

test("สร้างสัญญาณจากข้อมูลที่เก็บไว้ พร้อมบันทึกวันที่ของข้อมูลและที่มาของเหตุผล", () => {
  seedFull("TEST");
  const [result] = generateSignals(["TEST"], NOW);

  assert.equal(result.status, "created");
  assert.equal(result.action, "buy");

  const stored = findSignalOnDate("TEST", "2026-12-09")!;
  assert.equal(stored.data?.version, 1);
  assert.equal(stored.data?.dataAsOf.priceBarDate, "2026-12-08");
  assert.equal(stored.data?.dataAsOf.fundamentalsAccession, "0001045810-26-000075");
  assert.ok(stored.data!.reasons.length > 0);
  assert.ok(stored.data!.reasons.every((reason) => reason.source));
  assert.equal(stored.entryReasons.length + stored.riskReasons.length, stored.data!.reasons.length);
});

test("รันซ้ำวันเดียวกัน: ข้อมูลเดิม = ไม่เพิ่มแถว, ข้อมูลเปลี่ยน = แทนที่แถวเดิม", () => {
  seedFull("TEST");

  assert.equal(generateSignals(["TEST"], NOW)[0].status, "created");
  assert.equal(generateSignals(["TEST"], NOW)[0].status, "unchanged");
  assert.equal(signalCount(), 1);

  seedNews("TEST", "TEST ข่าว 4", -0.9);
  assert.equal(generateSignals(["TEST"], NOW)[0].status, "updated");
  assert.equal(signalCount(), 1);

  // วันถัดไปเป็นสัญญาณใหม่ของวันนั้น
  const tomorrow = new Date("2026-12-10T01:00:00Z");
  assert.equal(generateSignals(["TEST"], tomorrow)[0].status, "created");
  assert.equal(signalCount(), 2);
});

test("เทียบกับสัญญาณครั้งก่อนเพื่อบอกว่าเปลี่ยนไหม", () => {
  seedFull("TEST");
  createSignal({
    symbol: "TEST",
    asOf: "2026-12-08T01:00:00.000Z",
    action: "hold",
    confidence: 61,
    scores: { fundamentals: 50, valuation: 50, news: 50, technical: 50 },
    entryReasons: [],
    riskReasons: [],
  });

  const [result] = generateSignals(["TEST"], NOW);
  assert.equal(result.previousAction, "hold");
  assert.equal(result.previousConfidence, 61);
  assert.equal(result.action, "buy");
});

test("หุ้นที่ข้อมูลไม่พอถูกข้ามและรายงานเหตุผล ไม่กระทบตัวอื่น ไม่มีแถวสัญญาณปลอม", () => {
  seedFull("GOOD");
  upsertBars(makeBars({ symbol: "THIN", count: 20, endDate: "2026-12-08" }));

  const results = generateSignals(["THIN", "GOOD"], NOW);
  const thin = results.find((item) => item.symbol === "THIN")!;
  const good = results.find((item) => item.symbol === "GOOD")!;

  assert.equal(thin.status, "skipped");
  assert.match(thin.reason ?? "", /ข้อมูลไม่พอออกสัญญาณ/);
  assert.equal(thin.layers?.technical.status, "none");
  assert.equal(good.status, "created");
  assert.equal(findSignalOnDate("THIN", "2026-12-09"), null);

  const summary = summarizeSignals(results);
  assert.equal(summary.status, "ok");
  assert.match(summary.detail, /ข้อมูลไม่พอ THIN/);
});

test("ETF ไม่มีงบ: ออกสัญญาณจากข่าวและเทคนิค และเก็บเหตุผลว่าทำไมชั้นงบว่าง", () => {
  upsertBars(makeBars({ symbol: "VOOX", count: 300, endDate: "2026-12-08", close: (i) => 100 + i * 0.3 }));
  upsertQuote({ symbol: "VOOX", asOf: "2026-12-09T00:30:00.000Z", price: 189 });
  setCachedFundamentals("VOOX", {
    fetchedAt: NOW.toISOString(),
    cik: null,
    metrics: null,
    unavailable: "ไม่พบใน SEC company_tickers (ETF/กองทุนไม่มีงบ XBRL)",
  });
  seedNews("VOOX", "VOOX ข่าว 1", 0.5);
  seedNews("VOOX", "VOOX ข่าว 2", 0.4);
  seedNews("VOOX", "VOOX ข่าว 3", 0.4);

  const [result] = generateSignals(["VOOX"], NOW);
  assert.equal(result.status, "created");

  const stored = listRecentSignals(1)[0];
  assert.equal(stored.data?.layers.fundamentals.status, "none");
  assert.match(stored.data?.layers.fundamentals.missing[0] ?? "", /ETF/);
  assert.equal(stored.data?.coverage, 0.45);
});

test("ETF ในพอร์ต: ข้ามชั้นงบ/มูลค่า ใช้สัดส่วนพอร์ตแทน และอ่านกลับเป็น null ไม่ใช่ 50", () => {
  seedFull("STK");
  upsertBars(makeBars({ symbol: "VOOX", count: 300, endDate: "2026-12-08", close: (i) => 100 + i * 0.3 }));
  upsertQuote({ symbol: "VOOX", asOf: "2026-12-09T00:30:00.000Z", price: 189 });
  setCachedFundamentals("VOOX", {
    fetchedAt: NOW.toISOString(),
    cik: null,
    metrics: null,
    unavailable: "ไม่พบใน SEC company_tickers (ETF/กองทุนไม่มีงบ XBRL)",
  });
  seedNews("VOOX", "VOOX ข่าว 1", 0.5);
  seedNews("VOOX", "VOOX ข่าว 2", 0.4);
  seedNews("VOOX", "VOOX ข่าว 3", 0.4);

  // VOOX 100 หุ้น × 189 = 18,900 และ STK 100 หุ้น × 219.6 = 21,960
  createHolding({ symbol: "VOOX", assetType: "etf", shares: 100, avgCost: 150 });
  createHolding({ symbol: "STK", shares: 100, avgCost: 150 });

  const results = generateSignals(["VOOX", "STK"], NOW);
  const etf = results.find((item) => item.symbol === "VOOX")!;
  assert.equal(etf.status, "created");
  assert.notEqual(etf.action, "sell");
  assert.notEqual(etf.action, "trim");

  const stored = findSignalOnDate("VOOX", "2026-12-09")!;
  assert.equal(stored.data?.assetType, "etf");
  assert.equal(stored.data?.layers.fundamentals.status, "skipped");
  assert.equal(stored.data?.layers.valuation.status, "skipped");
  assert.ok(Math.abs((stored.data?.portfolioGuard?.weight ?? 0) - 18900 / 40860) < 0.001);
  assert.equal(stored.data?.portfolioGuard?.cap, 0.75);
  assert.equal(stored.data?.portfolioGuard?.penalty, 0);
  assert.equal(stored.data?.coverage, 1);
  assert.equal(stored.scores.fundamentals, null);
  assert.equal(stored.scores.valuation, null);
  assert.equal(typeof stored.scores.technical, "number");

  // หุ้นปกติในพอร์ตเดียวกันไม่ถูกเปลี่ยนวิธีคิด
  const stock = findSignalOnDate("STK", "2026-12-09")!;
  assert.equal(stock.data?.assetType, "stock");
  assert.equal(stock.data?.portfolioGuard, undefined);
  assert.equal(typeof stock.scores.fundamentals, "number");
});

test("ยังไม่เคยดึงงบ: บอกว่ายังไม่เคยดึง ไม่ใช่เงียบ", () => {
  upsertBars(makeBars({ symbol: "NOFUND", count: 300, endDate: "2026-12-08" }));
  seedNews("NOFUND", "NOFUND ข่าว 1", 0.5);
  seedNews("NOFUND", "NOFUND ข่าว 2", 0.5);
  seedNews("NOFUND", "NOFUND ข่าว 3", 0.5);

  const [result] = generateSignals(["NOFUND"], NOW);
  assert.equal(result.layers?.fundamentals.missing[0], "ยังไม่เคยดึงงบจาก SEC");
});
