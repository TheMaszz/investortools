import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBriefFromSignals } from "@/lib/jobs/brief";
import type { SymbolSignalResult } from "@/lib/jobs/signals";

test("สรุปเช้าแสดงเฉพาะสัญญาณที่เปลี่ยนจากครั้งก่อน", () => {
  const results: SymbolSignalResult[] = [
    { symbol: "NVDA", status: "created", action: "trim", confidence: 72, previousAction: "hold", previousConfidence: 61 },
    { symbol: "AAPL", status: "created", action: "hold", confidence: 60, previousAction: "hold", previousConfidence: 58 },
    { symbol: "MSFT", status: "created", action: "buy", confidence: 80, previousAction: null },
  ];
  const brief = buildBriefFromSignals(results);

  assert.equal(brief.items.length, 2);
  assert.match(brief.summary, /2 สัญญาณที่เปลี่ยน/);
  assert.match(brief.items[0].text, /ถือ → ลดสัดส่วน/);
  assert.match(brief.items[0].text, /เดิม 61%/);
  assert.match(brief.items[1].text, /สัญญาณแรก/);
  assert.equal(brief.items.some((item) => item.symbol === "AAPL"), false);
});

test("ไม่มีอะไรเปลี่ยนก็ยังมีสรุป และตัวที่ข้อมูลไม่พอถูกรายงานเป็นรายการเตือน", () => {
  const brief = buildBriefFromSignals([
    { symbol: "NVDA", status: "unchanged", action: "hold", confidence: 60, previousAction: "hold" },
    { symbol: "NEW", status: "skipped", reason: "ข้อมูลไม่พอออกสัญญาณ: ใช้ได้ 0%" },
  ]);

  assert.match(brief.summary, /ไม่มีสัญญาณที่เปลี่ยน/);
  assert.equal(brief.items.length, 1);
  assert.equal(brief.items[0].kind, "risk");
  assert.equal(brief.items[0].symbol, "NEW");
});

test("ไม่มีสัญญาณเลยเพราะข้อมูลไม่พอ: บอกตรง ๆ ไม่แต่งสรุป", () => {
  const brief = buildBriefFromSignals([{ symbol: "NEW", status: "skipped", reason: "ข้อมูลไม่พอ" }]);
  assert.match(brief.summary, /ข้อมูลไม่พอ/);
});
