import assert from "node:assert/strict";
import { test } from "node:test";
import { isHit } from "@/lib/scoring/outcome";
import { getMarketStatus } from "@/lib/market";

test("buy และ hold ถูกทางเมื่อราคาขึ้น", () => {
  assert.equal(isHit("buy", 4.2), true);
  assert.equal(isHit("hold", -1), false);
});

test("sell และ trim ถูกทางเมื่อราคาลง", () => {
  assert.equal(isHit("sell", -12), true);
  assert.equal(isHit("trim", 3), false);
});

test("ราคาไม่เปลี่ยนนับเป็นพลาดทุกสัญญาณ", () => {
  assert.equal(isHit("buy", 0), false);
  assert.equal(isHit("sell", 0), false);
});

test("ตลาดสหรัฐเปิดช่วงเวลาทำการวันธรรมดา", () => {
  // Tuesday 15:00 UTC is 10:00 in New York during winter.
  assert.equal(getMarketStatus(new Date("2026-12-08T15:00:00Z")).phase, "open");
  // Tuesday 22:00 UTC is 17:00 in New York.
  assert.equal(getMarketStatus(new Date("2026-12-08T22:00:00Z")).phase, "after");
  // Saturday is closed.
  assert.equal(getMarketStatus(new Date("2026-12-12T15:00:00Z")).phase, "closed");
});
