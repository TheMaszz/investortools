import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { getCachedFundamentals } from "@/lib/db/repositories/fundamentals-cache";
import { refreshFundamentals, summarizeFundamentals } from "@/lib/jobs/fundamentals";
import { parseCompanyFacts, type SecCompany } from "@/lib/providers/sec-edgar";
import { useMemoryDb } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T01:00:00Z");
const facts = parseCompanyFacts(
  JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/analysis/fixtures/nvda-companyfacts.json"), "utf8")),
);

function setup(overrides: { failCik?: string } = {}) {
  const calls = { tickers: 0, facts: [] as string[] };
  const tickers = new Map<string, SecCompany>([
    ["NVDA", { cik: "0001045810", name: "NVIDIA CORP" }],
    ["BAD", { cik: "0000000099", name: "BAD CO" }],
    ["BRK-B", { cik: "0001067983", name: "BERKSHIRE" }],
  ]);
  return {
    calls,
    options: {
      now: NOW,
      throttle: async () => {},
      tickerMap: async () => {
        calls.tickers += 1;
        return tickers;
      },
      companyFacts: async (cik: string) => {
        calls.facts.push(cik);
        if (cik === (overrides.failCik ?? "0000000099")) throw new Error("SEC ตอบกลับ 429");
        return facts;
      },
    },
  };
}

beforeEach(() => {
  useMemoryDb();
});

test("ดึงงบ NVDA ลง cache, ETF ที่ไม่มีใน SEC ถูกบันทึกว่าไม่มีงบพร้อมเหตุผล", async () => {
  const { options, calls } = setup();
  const results = await refreshFundamentals(["NVDA", "VOO"], options);

  assert.deepEqual(
    results.map((item) => `${item.symbol}:${item.status}`),
    ["NVDA:refreshed", "VOO:unavailable"],
  );
  assert.equal(calls.tickers, 1);
  assert.deepEqual(calls.facts, ["0001045810"]);

  const nvda = getCachedFundamentals("NVDA")!;
  assert.equal(nvda.metrics?.latestFiling?.accession, "0001045810-26-000075");
  assert.equal(nvda.cik, "0001045810");

  const voo = getCachedFundamentals("VOO")!;
  assert.equal(voo.metrics, null);
  assert.match(voo.unavailable ?? "", /ETF/);
});

test("ใช้ cache ถ้ายังไม่หมดอายุ ไม่ยิง SEC เลย แม้แต่ไฟล์รายชื่อ", async () => {
  const first = setup();
  await refreshFundamentals(["NVDA", "VOO"], first.options);

  const second = setup();
  const results = await refreshFundamentals(["NVDA", "VOO"], { ...second.options, now: new Date("2026-12-12T00:00:00Z") });
  assert.deepEqual(results.map((item) => item.status), ["cached", "cached"]);
  assert.equal(second.calls.tickers, 0);
  assert.equal(second.calls.facts.length, 0);
});

test("cache หมดอายุหลัง 7 วัน ดึงใหม่", async () => {
  await refreshFundamentals(["NVDA"], setup().options);
  const later = setup();
  const results = await refreshFundamentals(["NVDA"], { ...later.options, now: new Date("2026-12-17T00:00:00Z") });
  assert.equal(results[0].status, "refreshed");
  assert.equal(later.calls.facts.length, 1);
});

test("symbol เดียวล้มเหลวไม่กระทบตัวอื่น และไม่ล้าง cache เดิมของตัวที่ล้ม", async () => {
  const first = setup({ failCik: "none" });
  await refreshFundamentals(["BAD"], first.options);
  const before = getCachedFundamentals("BAD");
  assert.ok(before?.metrics);

  const second = setup();
  const results = await refreshFundamentals(["BAD", "NVDA"], {
    ...second.options,
    now: new Date("2026-12-20T00:00:00Z"),
  });
  assert.equal(results.find((item) => item.symbol === "BAD")?.status, "failed");
  assert.equal(results.find((item) => item.symbol === "NVDA")?.status, "refreshed");
  assert.deepEqual(getCachedFundamentals("BAD"), before);

  const summary = summarizeFundamentals(results);
  assert.equal(summary.status, "ok");
  assert.match(summary.detail, /ล้มเหลว BAD/);
});

test("โหลดรายชื่อบริษัทไม่ได้: รายงาน failed ทุกตัวและไม่เขียน cache", async () => {
  const { options } = setup();
  const results = await refreshFundamentals(["NVDA"], {
    ...options,
    tickerMap: async () => {
      throw new Error("เครือข่ายล่ม");
    },
  });
  assert.equal(results[0].status, "failed");
  assert.equal(getCachedFundamentals("NVDA"), null);
  assert.equal(summarizeFundamentals(results).status, "failed");
});

test("share class ที่ใช้จุด (BRK.B) ค้นหาด้วยรูปแบบขีดของ SEC", async () => {
  const { options } = setup();
  const [result] = await refreshFundamentals(["BRK.B"], options);
  assert.equal(result.status, "refreshed");
  assert.equal(getCachedFundamentals("BRK.B")?.cik, "0001067983");
});
