import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { createHolding, getHolding, updateHolding } from "@/lib/db/repositories/holdings";
import { useMemoryDb } from "@/lib/testing/fixtures";

beforeEach(() => {
  useMemoryDb();
});

test("ประเภทสินทรัพย์ทั้งสามแบบบันทึกและอ่านกลับตรงกัน ค่าเริ่มต้นเป็นหุ้น", () => {
  const stock = createHolding({ symbol: "nvda", shares: 1, avgCost: 100 });
  const broad = createHolding({ symbol: "VOO", assetType: "etf", shares: 1, avgCost: 100 });
  const sector = createHolding({ symbol: "QQQ", assetType: "etf_sector", shares: 1, avgCost: 100 });

  assert.equal(stock.assetType, "stock");
  assert.equal(getHolding(broad.id)?.assetType, "etf");
  assert.equal(getHolding(sector.id)?.assetType, "etf_sector");
});

test("แก้ไขประเภทได้ และไม่ระบุ = คงค่าเดิม", () => {
  const holding = createHolding({ symbol: "QQQ", assetType: "etf_sector", shares: 1, avgCost: 100 });

  assert.equal(updateHolding(holding.id, { shares: 2 })?.assetType, "etf_sector");
  assert.equal(updateHolding(holding.id, { assetType: "etf" })?.assetType, "etf");
  assert.equal(updateHolding(holding.id, { assetType: "stock" })?.assetType, "stock");
  assert.equal(getHolding(holding.id)?.shares, 2);
});
