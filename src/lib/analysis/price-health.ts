import type { PriceBar } from "@/lib/domain/types";
import { diffDays, weekdaysAfter } from "@/lib/iso-date";

export const MIN_BARS_FOR_MA200 = 200;
/** วันทำการที่ยอมให้แท่งล่าสุดล้าหลังได้ (รองรับวันหยุดตลาดหนึ่งวัน) */
export const STALE_AFTER_WEEKDAYS = 3;
/** ช่องว่างระหว่างแท่งเกินกี่วันปฏิทินถึงถือว่าผิดปกติ (ศุกร์ถึงอังคารหลังวันหยุด = 4) */
export const MAX_NORMAL_GAP_DAYS = 5;
/** ราคา adjusted เปลี่ยนเกินนี้ในวันเดียว มักแปลว่า split/ปันผลไม่ถูกปรับ */
export const ADJUSTED_JUMP_THRESHOLD = 0.35;
/** ค่า adjusted ของวันเดียวกันต่างกันเกินนี้ (สัดส่วน) แปลว่ามีการปรับย้อนหลังใหม่ */
export const ADJUSTMENT_CHANGE_TOLERANCE = 1e-4;

export type PriceIssueCode =
  | "not_found"
  | "no_data"
  | "insufficient"
  | "stale"
  | "gap"
  | "adjusted_jump";

export interface PriceIssue {
  code: PriceIssueCode;
  message: string;
}

export type PriceHealthStatus = "ok" | "warning" | "insufficient" | "no_data" | "not_found";

export interface PriceGap {
  from: string;
  to: string;
  days: number;
}

export interface PriceJump {
  date: string;
  changePct: number;
}

export interface PriceHealth {
  symbol: string;
  status: PriceHealthStatus;
  barCount: number;
  firstDate: string | null;
  lastDate: string | null;
  /** วันทำการนับจากแท่งล่าสุดถึงวันนี้ */
  staleWeekdays: number | null;
  gaps: PriceGap[];
  jumps: PriceJump[];
  /** false เมื่อแท่งน้อยกว่า 200: ห้ามคำนวณ MA200 และต้องแสดง "ข้อมูลไม่พอ" */
  ma200Available: boolean;
  issues: PriceIssue[];
}

export interface PriceHealthOptions {
  /** YYYY-MM-DD */
  today: string;
  /** ผู้ให้ข้อมูลตอบว่าไม่รู้จัก symbol นี้ */
  notFound?: boolean;
}

/** ตรวจคุณภาพชุดราคาของหนึ่ง symbol (bars เรียงเก่า → ใหม่) */
export function assessPriceHealth(
  symbol: string,
  bars: PriceBar[],
  options: PriceHealthOptions,
): PriceHealth {
  const upper = symbol.toUpperCase();
  const issues: PriceIssue[] = [];
  const gaps: PriceGap[] = [];
  const jumps: PriceJump[] = [];

  const firstDate = bars[0]?.date ?? null;
  const lastDate = bars.at(-1)?.date ?? null;
  const ma200Available = bars.length >= MIN_BARS_FOR_MA200;
  const staleWeekdays = lastDate ? weekdaysAfter(lastDate, options.today) : null;

  for (let index = 1; index < bars.length; index += 1) {
    const previous = bars[index - 1];
    const current = bars[index];

    const days = diffDays(previous.date, current.date);
    if (days > MAX_NORMAL_GAP_DAYS) gaps.push({ from: previous.date, to: current.date, days });

    const change = current.adjClose / previous.adjClose - 1;
    if (Math.abs(change) > ADJUSTED_JUMP_THRESHOLD) {
      jumps.push({ date: current.date, changePct: change * 100 });
    }
  }

  if (options.notFound) {
    issues.push({ code: "not_found", message: "ผู้ให้ข้อมูลไม่รู้จัก symbol นี้" });
  } else if (bars.length === 0) {
    issues.push({ code: "no_data", message: "ยังไม่มีราคาย้อนหลัง รัน npm run backfill" });
  } else {
    if (!ma200Available) {
      issues.push({
        code: "insufficient",
        message: `ข้อมูลไม่พอ: มี ${bars.length} จาก ${MIN_BARS_FOR_MA200} แท่ง จึงไม่คำนวณ MA200`,
      });
    }
    if (staleWeekdays != null && staleWeekdays > STALE_AFTER_WEEKDAYS) {
      issues.push({
        code: "stale",
        message: `แท่งล่าสุด ${lastDate} ล้าหลัง ${staleWeekdays} วันทำการ`,
      });
    }
    if (gaps.length > 0) {
      const worst = gaps.reduce((a, b) => (b.days > a.days ? b : a));
      issues.push({
        code: "gap",
        message: `พบช่องว่าง ${gaps.length} จุด (ยาวสุด ${worst.days} วัน ช่วง ${worst.from} ถึง ${worst.to})`,
      });
    }
    if (jumps.length > 0) {
      issues.push({
        code: "adjusted_jump",
        message: `ราคา adjusted กระโดดผิดปกติ ${jumps.length} วัน (เช่น ${jumps[0].date}) ตรวจว่า split/ปันผลถูกปรับแล้ว`,
      });
    }
  }

  let status: PriceHealthStatus = "ok";
  if (options.notFound) status = "not_found";
  else if (bars.length === 0) status = "no_data";
  else if (!ma200Available) status = "insufficient";
  else if (issues.length > 0) status = "warning";

  return {
    symbol: upper,
    status,
    barCount: bars.length,
    firstDate,
    lastDate,
    staleWeekdays,
    gaps,
    jumps,
    ma200Available,
    issues,
  };
}

/**
 * เทียบ adjClose ของวันที่ซ้อนกันระหว่างที่เก็บไว้กับที่เพิ่งดึงมา
 * ถ้าต่างกัน แปลว่ามี split/ปันผลใหม่ทำให้ราคา adjusted ทั้งชุดถูกปรับย้อนหลัง
 * ต้อง refetch เต็มชุด ไม่งั้นรอยต่อระหว่างข้อมูลเก่ากับใหม่จะกระโดด
 */
export function adjustmentChanged(
  stored: PriceBar[],
  fetched: PriceBar[],
  tolerance = ADJUSTMENT_CHANGE_TOLERANCE,
): boolean {
  const storedByDate = new Map(stored.map((bar) => [bar.date, bar]));
  for (const bar of fetched) {
    const old = storedByDate.get(bar.date);
    if (!old) continue;
    if (Math.abs(bar.adjClose / old.adjClose - 1) > tolerance) return true;
  }
  return false;
}
