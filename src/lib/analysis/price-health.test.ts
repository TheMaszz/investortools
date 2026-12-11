import assert from "node:assert/strict";
import { test } from "node:test";
import { adjustmentChanged, assessPriceHealth } from "@/lib/analysis/price-health";
import {
  evaluateTechnicalsFromBars,
  sma,
  smaSeries,
  technicalInputFromBars,
} from "@/lib/analysis/technicals";
import { makeBars } from "@/lib/testing/fixtures";

const TODAY = "2026-12-09";

test("ข้อมูล 250 แท่งที่สดและต่อเนื่อง = ok และคำนวณ MA200 ได้", () => {
  const bars = makeBars({ count: 250, endDate: "2026-12-08" });
  const health = assessPriceHealth("TEST", bars, { today: TODAY });

  assert.equal(health.status, "ok");
  assert.equal(health.barCount, 250);
  assert.equal(health.ma200Available, true);
  assert.deepEqual(health.issues, []);
});

test("น้อยกว่า 200 แท่ง = ข้อมูลไม่พอ และไม่คำนวณ MA200", () => {
  const bars = makeBars({ count: 199, endDate: "2026-12-08" });
  const health = assessPriceHealth("TEST", bars, { today: TODAY });

  assert.equal(health.status, "insufficient");
  assert.equal(health.ma200Available, false);
  assert.match(health.issues[0].message, /ข้อมูลไม่พอ/);

  const evaluation = evaluateTechnicalsFromBars(bars);
  assert.equal(evaluation.sma200, null);
  assert.notEqual(evaluation.sma50, null);
});

test("ตรวจความสด ช่องว่าง และ symbol ที่ไม่พบ", () => {
  const stale = assessPriceHealth("TEST", makeBars({ count: 250, endDate: "2026-11-27" }), {
    today: TODAY,
  });
  assert.ok(stale.issues.some((issue) => issue.code === "stale"));
  assert.equal(stale.status, "warning");

  const bars = makeBars({ count: 250, endDate: "2026-12-08" });
  const withGap = [...bars.slice(0, 100), ...bars.slice(110)];
  const gapped = assessPriceHealth("TEST", withGap, { today: TODAY });
  assert.equal(gapped.gaps.length, 1);
  assert.ok(gapped.gaps[0].days > 5);
  assert.ok(gapped.issues.some((issue) => issue.code === "gap"));

  const missing = assessPriceHealth("ZZZZ", [], { today: TODAY, notFound: true });
  assert.equal(missing.status, "not_found");

  const empty = assessPriceHealth("NEW", [], { today: TODAY });
  assert.equal(empty.status, "no_data");
});

test("วันหยุดสุดสัปดาห์ยาวและวันหยุดตลาดหนึ่งวันไม่ถูกนับเป็นความผิดปกติ", () => {
  // แท่งล่าสุดวันศุกร์ ตรวจวันอังคาร (จันทร์เป็นวันหยุด)
  const bars = makeBars({ count: 250, endDate: "2026-12-04" });
  const health = assessPriceHealth("TEST", bars, { today: "2026-12-08" });
  assert.equal(health.staleWeekdays, 2);
  assert.equal(health.status, "ok");
});

test("ตัวชี้วัดคำนวณจากชุด adjusted ไม่ใช่ราคาดิบ", () => {
  // ราคาดิบ 100 คงที่ แต่ adjusted ครึ่งหนึ่งของช่วงแรก (เหมือนมี split/ปันผลย้อนหลัง)
  const bars = makeBars({
    count: 60,
    endDate: "2026-12-08",
    close: () => 100,
    adjFactor: (index) => (index < 30 ? 0.5 : 1),
  });

  const input = technicalInputFromBars(bars);
  assert.equal(input.closes[0], 50);
  assert.equal(input.closes.at(-1), 100);

  const evaluation = evaluateTechnicalsFromBars(bars);
  const expected = sma(input.closes, 50);
  assert.equal(evaluation.sma50, expected);
  assert.notEqual(evaluation.sma50, 100);
});

test("smaSeries ตรงกับ sma ทุกตำแหน่ง", () => {
  const values = Array.from({ length: 60 }, (_, index) => 10 + Math.sin(index) * 3);
  const series = smaSeries(values, 50);

  assert.equal(series.length, 60);
  assert.equal(series[48], null);
  for (let index = 49; index < values.length; index += 1) {
    assert.ok(Math.abs((series[index] as number) - (sma(values.slice(0, index + 1), 50) as number)) < 1e-9);
  }
});

test("adjustmentChanged จับการปรับราคาย้อนหลังในช่วงที่ซ้อนกัน", () => {
  const stored = makeBars({ count: 10, endDate: "2026-12-08" });
  const sameAgain = stored.slice(5);
  assert.equal(adjustmentChanged(stored, sameAgain), false);

  const dividendAdjusted = stored.slice(5).map((bar) => ({ ...bar, adjClose: bar.adjClose * 0.995 }));
  assert.equal(adjustmentChanged(stored, dividendAdjusted), true);

  const noOverlap = makeBars({ count: 3, endDate: "2026-12-30" });
  assert.equal(adjustmentChanged(stored, noOverlap), false);
});
