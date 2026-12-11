import type { PriceBar } from "@/lib/domain/types";

/**
 * สัญญากลางของแหล่งราคารายวัน job และ repository รู้จักแค่ไฟล์นี้
 * จะสลับไป Twelve Data ได้โดยเขียน provider ใหม่ให้ตรง interface แล้วแก้บรรทัดเดียวใน providers/prices.ts
 */

export class PriceNotFoundError extends Error {
  constructor(provider: string, symbol: string) {
    super(`${provider} ไม่พบ symbol ${symbol}`);
    this.name = "PriceNotFoundError";
  }
}

export class PriceRateLimitError extends Error {
  constructor(provider: string, detail = "") {
    super(`${provider} ชน rate limit${detail ? `: ${detail.slice(0, 200)}` : ""}`);
    this.name = "PriceRateLimitError";
  }
}

/** key ผิด/หมดสิทธิ์: ทุก symbol จะล้มเหมือนกัน จึงควรหยุดทั้งชุด */
export class PriceAuthError extends Error {
  constructor(provider: string, status: number) {
    super(`${provider} ปฏิเสธ API key (HTTP ${status})`);
    this.name = "PriceAuthError";
  }
}

export interface DailyBarsResult {
  /** เรียงเก่า → ใหม่ ไม่ซ้ำวัน */
  bars: PriceBar[];
  /** จำนวนแถวที่ตัดทิ้งเพราะค่าไม่สมเหตุสมผล (ราคา <= 0, high < low ฯลฯ) */
  rejected: number;
}

export interface PriceProvider {
  /** เก็บลงคอลัมน์ price_bars.source */
  id: string;
  label: string;
  isConfigured(): boolean;
  /** หน่วงขั้นต่ำระหว่างคำขอแต่ละ symbol (ms) */
  requestDelayMs: number;
  /** from/to เป็น YYYY-MM-DD; to ไม่ระบุ = ล่าสุดที่มี */
  fetchDailyBars(symbol: string, from: string, to?: string): Promise<DailyBarsResult>;
}
