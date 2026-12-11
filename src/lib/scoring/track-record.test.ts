import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeStats,
  confidenceBand,
  directionalExcess,
  isBeatMarket,
  summarizeTrackRecord,
  type TrackRow,
} from "@/lib/scoring/track-record";

function row(overrides: Partial<TrackRow>): TrackRow {
  return {
    action: "buy",
    confidence: 70,
    horizonDays: 90,
    returnPct: 5,
    benchmarkReturnPct: 3,
    ...overrides,
  };
}

test("ชนะตลาดไม่ใช่แค่ราคาขึ้น: buy ที่ขึ้น 5% แต่ SPY ขึ้น 8% = พลาด", () => {
  assert.equal(isBeatMarket("buy", 5, 3), true);
  assert.equal(isBeatMarket("buy", 5, 8), false);
  assert.equal(isBeatMarket("hold", -2, -6), true, "ลง 2% แต่ตลาดลง 6% ถือเป็นชนะตลาด");
  assert.equal(isBeatMarket("buy", 4, 4), false, "เท่ากันนับว่าพลาด");
});

test("sell/trim ถูกเมื่อหุ้นแพ้ตลาด และ excess คิดตามทิศของสัญญาณ", () => {
  assert.equal(isBeatMarket("sell", -1, 6), true);
  assert.equal(isBeatMarket("trim", 10, 6), false);
  assert.equal(directionalExcess("sell", -1, 6), 7);
  assert.equal(directionalExcess("buy", 10, 6), 4);
});

test("แบ่งระดับความมั่นใจตามเกณฑ์", () => {
  assert.equal(confidenceBand(95).id, "high");
  assert.equal(confidenceBand(80).id, "high");
  assert.equal(confidenceBand(79).id, "medium");
  assert.equal(confidenceBand(65).id, "medium");
  assert.equal(confidenceBand(64).id, "low");
  assert.equal(confidenceBand(0).id, "low");
});

test("สถิติ: นับเฉพาะแถวที่มี SPY สำหรับอัตราชนะตลาด และเตือนเมื่อตัวอย่างน้อยกว่า 20", () => {
  const rows: TrackRow[] = [
    row({ returnPct: 5, benchmarkReturnPct: 3 }),
    row({ returnPct: 1, benchmarkReturnPct: 4 }),
    row({ returnPct: 2, benchmarkReturnPct: null }),
  ];
  const stats = computeStats(rows);

  assert.equal(stats.total, 3);
  assert.equal(stats.n, 2);
  assert.equal(stats.wins, 1);
  assert.equal(stats.winRate, 0.5);
  assert.equal(stats.directionHits, 3);
  assert.equal(stats.lowSample, true);
  assert.ok(Math.abs((stats.averageExcessPct ?? 0) - (2 + -3) / 2) < 1e-9);
});

test("ตัวอย่างครบ 20 ไม่ถูกเตือน และไม่มีข้อมูลเลย = null ไม่ใช่ 0%", () => {
  const enough = computeStats(Array.from({ length: 20 }, () => row({})));
  assert.equal(enough.lowSample, false);
  assert.equal(enough.winRate, 1);

  const none = computeStats([]);
  assert.equal(none.winRate, null);
  assert.equal(none.averageExcessPct, null);
  assert.equal(none.directionRate, null);
  assert.equal(none.lowSample, true);
});

test("สรุปแยกตามระดับความมั่นใจและจุดตรวจ", () => {
  const rows: TrackRow[] = [
    row({ confidence: 90, horizonDays: 30, returnPct: 4, benchmarkReturnPct: 1 }),
    row({ confidence: 85, horizonDays: 90, returnPct: -2, benchmarkReturnPct: 3 }),
    row({ confidence: 70, horizonDays: 90, returnPct: 6, benchmarkReturnPct: 2 }),
    row({ confidence: 58, horizonDays: 90, returnPct: 1, benchmarkReturnPct: 2, action: "sell" }),
  ];
  const summary = summarizeTrackRecord(rows, [30, 90]);

  assert.equal(summary.overall[30].n, 1);
  assert.equal(summary.overall[90].n, 3);

  const high = summary.byBand.find((band) => band.id === "high")!;
  assert.equal(high.stats[30].n, 1);
  assert.equal(high.stats[90].n, 1);
  assert.equal(high.stats[90].wins, 0);

  const low = summary.byBand.find((band) => band.id === "low")!;
  assert.equal(low.stats[90].wins, 1, "sell ที่แพ้ตลาดนับเป็นถูก");

  const sell = summary.byAction.find((item) => item.action === "sell")!;
  assert.equal(sell.stats[90].n, 1);
  assert.ok(summary.byBand.every((band) => band.stats[90].lowSample));
});
