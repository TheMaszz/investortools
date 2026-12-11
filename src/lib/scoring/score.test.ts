import assert from "node:assert/strict";
import { test } from "node:test";
import { ETF_LAYER_WEIGHTS } from "@/config/scoring";
import {
  combineLayers,
  decideAction,
  positionWeightCap,
  positionWeightPenalty,
  weightedScore,
} from "@/lib/scoring/score";
import { rsi, sma } from "@/lib/analysis/technicals";
import { buildSignalDraft } from "@/lib/analysis/signal";

test("weightedScore ให้น้ำหนักตาม config และอยู่ระหว่าง 0 ถึง 100", () => {
  const score = weightedScore({
    fundamentals: 80,
    valuation: 60,
    news: 70,
    technical: 50,
  });
  assert.equal(score, 66.5);
});

test("fundamentals ต่ำกว่า 30 ต้องเป็น sell แม้คะแนนรวมดี", () => {
  const decision = decideAction(90, {
    fundamentals: 20,
    valuation: 95,
    news: 95,
    technical: 95,
  });
  assert.equal(decision.action, "sell");
  assert.match(decision.reason ?? "", /พื้นฐาน/);
});

test("ชั้นพื้นฐานที่ไม่มีข้อมูล (null) ไม่กระตุ้นกฎ override ทั้งสองข้อ", () => {
  const sell = decideAction(20, { fundamentals: null, news: 20, technical: 20 });
  assert.equal(sell.action, "sell");
  assert.equal(sell.reason, null);
  assert.equal(sell.confidence, 80);

  const hold = decideAction(55, { fundamentals: null });
  assert.equal(hold.action, "hold");
  assert.equal(hold.reason, null);
  assert.equal(decideAction(55, {}).action, "hold");
});

test("combineLayers: ชั้น none/skipped เป็น null ใน scored และ ETF ใช้น้ำหนักข่าว/เทคนิคที่เหลือ", () => {
  const combined = combineLayers(
    {
      fundamentals: { score: null, status: "skipped" },
      valuation: { score: null, status: "skipped" },
      news: { score: 60, status: "ok" },
      technical: { score: 30, status: "ok" },
    },
    ETF_LAYER_WEIGHTS,
  );
  assert.ok(combined);
  assert.equal(combined.coverage, 1);
  assert.equal(combined.scored.fundamentals, null);
  assert.equal(combined.scored.valuation, null);
  // (60×0.25 + 30×0.2) / 0.45 = 21 / 0.45
  assert.equal(combined.total, 46.7);
});

test("positionWeightCap: หุ้น 15% · ETF ตลาดกว้าง 75% · ETF เฉพาะกลุ่ม 25%", () => {
  assert.equal(positionWeightCap("stock"), 0.15);
  assert.equal(positionWeightCap("etf"), 0.75);
  assert.equal(positionWeightCap("etf_sector"), 0.25);
});

test("positionWeightPenalty: ใต้เพดาน = 0, เกินแล้วหักเป็นเส้นตรง, หักเต็ม 20 ที่ 1.5 เท่า, ไม่เคยติดลบ", () => {
  assert.equal(positionWeightPenalty(0, 0.75), 0);
  assert.equal(positionWeightPenalty(0.5, 0.75), 0);
  assert.equal(positionWeightPenalty(0.75, 0.75), 0);
  assert.equal(positionWeightPenalty(0.9, 0.75), 8);
  assert.equal(positionWeightPenalty(1.125, 0.75), 20);
  assert.equal(positionWeightPenalty(5, 0.75), 20);
  assert.equal(positionWeightPenalty(0.5, 0), 0);
});

test("คะแนนรวมเกิน 70 เป็น buy", () => {
  const decision = decideAction(72, {
    fundamentals: 70,
    valuation: 70,
    news: 75,
    technical: 75,
  });
  assert.equal(decision.action, "buy");
});

test("sma และ rsi คำนวณจากชุดราคา", () => {
  assert.equal(sma([1, 2, 3, 4, 5], 5), 3);
  assert.equal(sma([1, 2], 5), null);
  assert.equal(rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), 100);
});

test("โซนซื้อและจุดยอมแพ้อ้างอิง ATR", () => {
  const draft = buildSignalDraft({
    symbol: "TEST",
    price: 100,
    atr14: 2,
    scores: { fundamentals: 80, valuation: 75, news: 80, technical: 80 },
    valuationStretched: false,
  });
  assert.equal(draft.action, "buy");
  assert.equal(draft.buyZoneLow, 98.5);
  assert.equal(draft.buyZoneHigh, 99.7);
  assert.equal(draft.target, 108);
  assert.equal(draft.stop, 96);
});
