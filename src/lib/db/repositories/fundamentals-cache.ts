import { getSetting, setSetting } from "./settings";
import type { SecMetrics } from "@/lib/analysis/sec-facts";

/**
 * cache ตัวเลขพื้นฐานที่สกัดแล้วต่อ symbol (เก็บใน app_settings ไม่เพิ่มตาราง)
 * งบเปลี่ยนปีละสี่ครั้ง จึงไม่ต้องโหลด companyfacts ก้อนใหญ่จาก SEC ทุกวัน
 */
export interface CachedFundamentals {
  fetchedAt: string;
  cik: string | null;
  /** null = ไม่มีงบให้ดึง (เช่น ETF) หรือดึงไม่สำเร็จ */
  metrics: SecMetrics | null;
  /** เหตุผลเมื่อ metrics เป็น null */
  unavailable: string | null;
}

const key = (symbol: string) => `sec:fundamentals:${symbol.toUpperCase()}`;

export function getCachedFundamentals(symbol: string): CachedFundamentals | null {
  const raw = getSetting(key(symbol));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CachedFundamentals;
  } catch {
    return null;
  }
}

export function setCachedFundamentals(symbol: string, value: CachedFundamentals): void {
  setSetting(key(symbol), JSON.stringify(value));
}
