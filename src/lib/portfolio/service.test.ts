import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createHolding } from "@/lib/db/repositories/holdings";
import { upsertQuote } from "@/lib/db/repositories/quotes";
import { getPortfolioSummary, getSymbolPositions } from "@/lib/portfolio/service";
import { useMemoryDb } from "@/lib/testing/fixtures";

beforeEach(() => {
  useMemoryDb();
});

function price(symbol: string, value: number) {
  upsertQuote({ symbol, asOf: "2026-12-09T00:00:00.000Z", price: value });
}

test("กลุ่มที่มีแต่ ETF ตลาดกว้างไม่นับเทียบเพดานกลุ่ม แต่ ETF เฉพาะกลุ่มและหุ้นนับตามปกติ", () => {
  createHolding({ symbol: "VOO", assetType: "etf", sector: "ETF", shares: 10, avgCost: 1 });
  createHolding({ symbol: "QQQ", assetType: "etf_sector", sector: "Tech ETF", shares: 10, avgCost: 1 });
  createHolding({ symbol: "NVDA", sector: "Technology", shares: 10, avgCost: 1 });
  for (const symbol of ["VOO", "QQQ", "NVDA"]) price(symbol, 100);

  const sectors = Object.fromEntries(
    getPortfolioSummary().sectors.map((sector) => [sector.sector, sector.exemptFromSectorLimit]),
  );
  assert.deepEqual(sectors, { ETF: true, "Tech ETF": false, Technology: false });
});

test("getSymbolPositions: รวมสัดส่วนทุกล็อต และถ้าประเภทไม่ตรงกันใช้ประเภทที่เพดานต่ำกว่า", () => {
  createHolding({ symbol: "VOO", assetType: "etf", account: "A", shares: 5, avgCost: 1 });
  createHolding({ symbol: "VOO", assetType: "etf_sector", account: "B", shares: 5, avgCost: 1 });
  createHolding({ symbol: "NVDA", shares: 10, avgCost: 1 });
  price("VOO", 100);
  price("NVDA", 100);

  const positions = getSymbolPositions();
  assert.equal(positions.get("VOO")?.assetType, "etf_sector");
  assert.ok(Math.abs((positions.get("VOO")?.weight ?? 0) - 0.5) < 1e-9);
  assert.equal(positions.get("NVDA")?.assetType, "stock");
});
