import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { analyzeFlow, extractSecMetrics, type SecFact } from "@/lib/analysis/sec-facts";
import { parseCompanyFacts, parseSubmissions, parseTickerFile, toSecTicker } from "@/lib/providers/sec-edgar";

/**
 * fixtures/nvda-companyfacts.json คือ SEC companyfacts ของ NVIDIA ที่ตัดเหลือเฉพาะ concept ที่ใช้
 * และเฉพาะรายการตั้งแต่กลางปี 2023 (ดึงจาก data.sec.gov จริง) ตัวเลขที่ assert ด้านล่างอ่านมาจากไฟล์นี้
 */
const nvda = parseCompanyFacts(
  JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/analysis/fixtures/nvda-companyfacts.json"), "utf8")),
);
const NOW = new Date("2026-12-09T00:00:00Z");

function fact(start: string | undefined, end: string, val: number, filed = end): SecFact {
  return { start, end, val, accn: `0000000000-00-${end}`, form: "10-Q", filed };
}

test("analyzeFlow: TTM = ปีงบ + YTD ปัจจุบัน − YTD ปีก่อน และโตเทียบ YTD ปีก่อน", () => {
  const result = analyzeFlow([
    fact("2024-01-01", "2024-12-31", 1000),
    fact("2025-01-01", "2025-12-31", 1200),
    fact("2025-01-01", "2025-06-30", 500), // YTD ปีก่อน
    fact("2026-01-01", "2026-06-30", 700), // YTD ปัจจุบัน
    fact("2026-04-01", "2026-06-30", 380), // ไตรมาสเดี่ยว ต้องไม่ถูกใช้เป็น YTD
  ]);
  assert.ok(result);
  assert.equal(result.basis, "ttm");
  assert.equal(result.value, 1200 + 700 - 500);
  assert.equal(result.growthPct, (700 / 500 - 1) * 100);
  assert.equal(result.periodEnd, "2026-06-30");
});

test("analyzeFlow: ไม่มี YTD ให้ใช้ปีงบล่าสุดและโตเทียบปีก่อน", () => {
  const result = analyzeFlow([fact("2024-01-01", "2024-12-31", 1000), fact("2025-01-01", "2025-12-31", 1100)]);
  assert.ok(result);
  assert.equal(result.basis, "annual");
  assert.equal(result.value, 1100);
  assert.ok(Math.abs((result.growthPct ?? 0) - 10) < 1e-9);
});

test("analyzeFlow: ฐานเปรียบเทียบเป็นลบ/ศูนย์ ไม่คำนวณการเติบโต และไม่มีปีงบ = null", () => {
  const negativeBase = analyzeFlow([fact("2024-01-01", "2024-12-31", -50), fact("2025-01-01", "2025-12-31", 100)]);
  assert.equal(negativeBase?.growthPct, null);
  assert.equal(analyzeFlow([fact("2026-01-01", "2026-03-31", 10)]), null);
});

test("fact ซ้ำของงวดเดียวกันจากหลาย filing: ใช้ตัวที่ยื่นล่าสุด (ฉบับแก้ไขย้อนหลัง)", () => {
  const entry = (start: string, end: string, val: number, accn: string, filed: string) => ({
    start,
    end,
    val,
    accn,
    form: "10-K",
    filed,
  });
  const facts = parseCompanyFacts({
    cik: 1,
    entityName: "X",
    facts: {
      "us-gaap": {
        Revenues: {
          units: {
            USD: [
              entry("2024-01-01", "2024-12-31", 1000, "old-24", "2025-02-01"),
              entry("2025-01-01", "2025-12-31", 1100, "orig-25", "2026-02-01"),
              // ปีก่อนถูกรายงานซ้ำใน 10-K ถัดไปด้วยค่าที่ปรับใหม่
              entry("2024-01-01", "2024-12-31", 800, "restated-24", "2026-02-01"),
            ],
          },
        },
      },
    },
  });
  const metrics = extractSecMetrics(facts, "0000000001", new Date("2026-06-01T00:00:00Z"));
  assert.ok(Math.abs((metrics.revenueGrowthPct ?? 0) - 37.5) < 1e-9, `ได้ ${metrics.revenueGrowthPct}`);
  assert.equal(metrics.revenueTtm, 1100);
});

test("NVDA จริง: สกัดตัวเลขจาก filing ล่าสุดได้ครบและอยู่ในช่วงสมเหตุสมผล", () => {
  const metrics = extractSecMetrics(nvda, "0001045810", NOW);

  assert.equal(metrics.concepts.revenue, "Revenues", "tag รายได้ที่ใหม่ที่สุด ไม่ใช่ tag เก่า");
  assert.equal(metrics.basis, "ttm");
  assert.equal(metrics.periodEnd, "2026-07-26");
  assert.equal(metrics.latestFiling?.accession, "0001045810-26-000075");
  assert.match(metrics.latestFiling?.url ?? "", /\/data\/1045810\/000104581026000075\//);

  assert.ok((metrics.revenueGrowthPct ?? 0) > 0);
  assert.ok((metrics.epsGrowthPct ?? 0) > 0);
  for (const margin of [metrics.grossMarginPct, metrics.operatingMarginPct, metrics.freeCashFlowMarginPct]) {
    assert.ok(margin != null && margin > 0 && margin < 100, `margin ${margin}`);
  }
  assert.ok(metrics.debtToEquity != null && metrics.debtToEquity > 0 && metrics.debtToEquity < 2);
  assert.ok((metrics.epsTtm ?? 0) > 0);
  assert.ok((metrics.revenueTtm ?? 0) > 215_938_000_000, "TTM ต้องมากกว่าปีงบ FY2026 เมื่อรายได้กำลังโต");
  assert.deepEqual(metrics.missing, []);
  assert.ok(metrics.refs.revenue && metrics.refs.eps && metrics.refs.freeCashFlow);
});

test("NVDA: capex ใช้ tag ที่มีข้อมูลล่าสุด (ไม่ใช่ PaymentsToAcquirePropertyPlantAndEquipment ที่หยุดรายงานปี 2020)", () => {
  const metrics = extractSecMetrics(nvda, "0001045810", NOW);
  assert.equal(metrics.concepts.capex, "PaymentsToAcquireProductiveAssets");
});

test("ข้อมูลงบเก่าเกิน 18 เดือน ไม่ให้คะแนน", () => {
  const metrics = extractSecMetrics(nvda, "0001045810", new Date("2028-12-01T00:00:00Z"));
  assert.equal(metrics.revenueGrowthPct, null);
  assert.equal(metrics.revenueTtm, null);
  assert.match(metrics.missing[0], /เก่าเกิน/);
});

test("บริษัทที่ไม่มี tag รายได้ (เช่น ETF) ได้ตัวเลขว่างพร้อมเหตุผล", () => {
  const empty = parseCompanyFacts({ cik: 1, entityName: "X", facts: { "us-gaap": {} } });
  const metrics = extractSecMetrics(empty, "0000000001", NOW);
  assert.equal(metrics.revenueGrowthPct, null);
  assert.ok(metrics.missing.length > 0);
});

test("แปลง ticker เป็นรูปแบบ SEC และอ่านไฟล์ company_tickers", () => {
  assert.equal(toSecTicker("BRK.B"), "BRK-B");
  const map = parseTickerFile({
    "0": { cik_str: 1045810, ticker: "NVDA", title: "NVIDIA CORP" },
    "1": { cik_str: 1067983, ticker: "BRK-B", title: "BERKSHIRE HATHAWAY INC" },
  });
  assert.equal(map.get("NVDA")?.cik, "0001045810");
  assert.equal(map.get(toSecTicker("BRK.B"))?.name, "BERKSHIRE HATHAWAY INC");
  assert.equal(map.get("VOO"), undefined);
});

test("submissions แบบ columnar ถูกแปลงเป็นรายการ filing", () => {
  const parsed = parseSubmissions({
    cik: "1045810",
    name: "NVIDIA CORP",
    tickers: ["NVDA"],
    filings: {
      recent: {
        accessionNumber: ["0001-26-1", "0001-26-2"],
        filingDate: ["2026-08-26", "2026-05-20"],
        reportDate: ["2026-07-26", "2026-04-26"],
        form: ["10-Q", "10-Q"],
        primaryDocument: ["a.htm", "b.htm"],
        primaryDocDescription: ["10-Q", "10-Q"],
      },
    },
  });
  assert.equal(parsed.filings.recent.length, 2);
  assert.equal(parsed.filings.recent[1].accessionNumber, "0001-26-2");
  assert.equal(parsed.filings.recent[0].form, "10-Q");
});
