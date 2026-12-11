import { closeDb, getDatabasePath, getDb } from "@/lib/db/client";
import type { PriceBar } from "@/lib/domain/types";
import { addDays } from "@/lib/iso-date";

/**
 * ฐานข้อมูลในหน่วยความจำสำหรับเทสต์ เพื่อไม่ให้เทสต์แตะ data/ ที่มีพอร์ตจริงเด็ดขาด
 * เรียกซ้ำเพื่อเริ่มจากฐานข้อมูลว่างใหม่
 */
export function useMemoryDb() {
  process.env.DATABASE_PATH = ":memory:";
  closeDb();
  if (getDatabasePath() !== ":memory:") throw new Error("เทสต์ต้องใช้ฐานข้อมูลในหน่วยความจำเท่านั้น");
  return getDb();
}

/** วันทำการ (จันทร์ถึงศุกร์) `count` วัน เรียงเก่า → ใหม่ โดยวันสุดท้าย <= endDate */
export function weekdayDates(count: number, endDate: string): string[] {
  const dates: string[] = [];
  let cursor = endDate;
  while (dates.length < count) {
    const day = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) dates.push(cursor);
    cursor = addDays(cursor, -1);
  }
  return dates.reverse();
}

export interface MakeBarsOptions {
  symbol?: string;
  count: number;
  endDate: string;
  /** ราคาปิดดิบของแท่งลำดับที่ index */
  close?: (index: number) => number;
  /** ตัวคูณ adjusted ของแท่งลำดับที่ index (ค่าเริ่มต้น 1 = adjusted เท่าราคาดิบ) */
  adjFactor?: (index: number) => number;
  source?: string;
}

export function makeBars(options: MakeBarsOptions): PriceBar[] {
  const symbol = (options.symbol ?? "TEST").toUpperCase();
  const close = options.close ?? ((index) => 100 + index * 0.1);
  const factor = options.adjFactor ?? (() => 1);

  return weekdayDates(options.count, options.endDate).map((date, index) => {
    const c = close(index);
    const f = factor(index);
    return {
      symbol,
      date,
      open: c * 0.995,
      high: c * 1.01,
      low: c * 0.985,
      close: c,
      adjOpen: c * 0.995 * f,
      adjHigh: c * 1.01 * f,
      adjLow: c * 0.985 * f,
      adjClose: c * f,
      volume: 1_000_000,
      source: options.source ?? "test",
    };
  });
}
