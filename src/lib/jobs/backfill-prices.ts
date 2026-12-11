import {
  clearSymbolNotFound,
  countBars,
  firstBarDate,
  getBars,
  getLastFullRefetch,
  lastBarDate,
  markSymbolNotFound,
  setLastFullRefetch,
  upsertBars,
} from "@/lib/db/repositories/price-bars";
import { adjustmentChanged } from "@/lib/analysis/price-health";
import { addDays, addYears, diffDays, toIsoDate } from "@/lib/iso-date";
import { getPriceProvider } from "@/lib/providers/prices";
import {
  PriceAuthError,
  PriceNotFoundError,
  PriceRateLimitError,
  type DailyBarsResult,
  type PriceProvider,
} from "@/lib/providers/price-provider";

/** ดึงถอยหลังจากแท่งล่าสุดเท่านี้ เพื่อรับการแก้ราคาและตรวจว่า adjusted ถูกปรับย้อนหลังหรือไม่ */
export const OVERLAP_DAYS = 5;
/** refetch เต็มชุดทุกกี่วัน เพื่อให้ราคา adjusted ทั้งชุดตรงกันหลังมีปันผล/split */
export const FULL_REFETCH_INTERVAL_DAYS = 30;
export const DEFAULT_BACKFILL_YEARS = 2;

export type BackfillMode = "initial" | "incremental" | "full" | "full_adjustment_changed";

export type SymbolBackfillStatus =
  | "ok"
  | "no_data"
  | "not_found"
  | "failed"
  | "rate_limited"
  | "auth_failed"
  | "not_attempted";

export interface SymbolBackfillResult {
  symbol: string;
  status: SymbolBackfillStatus;
  mode: BackfillMode | null;
  /** จำนวนแท่งที่ผู้ให้ข้อมูลส่งมา */
  fetched: number;
  /** จำนวนแถวที่เพิ่มใหม่จริง (รันซ้ำแล้วต้องเป็น 0) */
  added: number;
  rejected: number;
  totalBars: number;
  message?: string;
}

export type BackfillStopReason = "rate_limit" | "auth" | "not_configured";

export interface BackfillReport {
  provider: string;
  startedAt: string;
  finishedAt: string;
  years: number;
  results: SymbolBackfillResult[];
  stopped: { reason: BackfillStopReason; symbol: string | null; message: string } | null;
}

export interface BackfillOptions {
  provider?: PriceProvider;
  now?: Date;
  /** หน่วงระหว่าง symbol (ms) ค่าเริ่มต้นตาม provider */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** บังคับ refetch เต็มชุดทุกตัว */
  forceFull?: boolean;
  onResult?: (result: SymbolBackfillResult) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** ตัวที่ยังไม่มีข้อมูลก่อน แล้วเรียงตามแท่งล่าสุดเก่าสุด เพื่อให้รันต่อหลังชน rate limit แล้วไม่ไล่ตัวเดิมซ้ำ */
function orderByStaleness(symbols: string[]) {
  const unique = [...new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))];
  return unique
    .map((symbol) => ({ symbol, last: lastBarDate(symbol) }))
    .sort((a, b) => {
      if (a.last === b.last) return a.symbol.localeCompare(b.symbol);
      if (a.last === null) return -1;
      if (b.last === null) return 1;
      return a.last.localeCompare(b.last);
    })
    .map((item) => item.symbol);
}

async function backfillSymbol(
  symbol: string,
  provider: PriceProvider,
  today: string,
  years: number,
  forceFull: boolean,
): Promise<SymbolBackfillResult> {
  const last = lastBarDate(symbol);
  const first = firstBarDate(symbol);
  const lastFull = getLastFullRefetch(symbol);
  const before = countBars(symbol);

  const windowStart = addYears(today, -years);
  // ไม่ตัดประวัติเก่าทิ้ง: refetch เต็มชุดเริ่มจากแท่งแรกที่เก็บไว้ ไม่งั้นแท่งเก่ากว่าหน้าต่างจะค้างราคา adjusted ชุดเก่า
  const fullFrom = first && first < windowStart ? first : windowStart;

  const fullDue =
    forceFull ||
    last === null ||
    lastFull === null ||
    diffDays(lastFull, today) >= FULL_REFETCH_INTERVAL_DAYS;

  let mode: BackfillMode = last === null ? "initial" : fullDue ? "full" : "incremental";
  let data: DailyBarsResult;

  if (fullDue) {
    data = await provider.fetchDailyBars(symbol, fullFrom);
  } else {
    const from = addDays(last!, -OVERLAP_DAYS);
    data = await provider.fetchDailyBars(symbol, from);

    if (adjustmentChanged(getBars(symbol, { from }), data.bars)) {
      data = await provider.fetchDailyBars(symbol, fullFrom);
      mode = "full_adjustment_changed";
    }
  }

  clearSymbolNotFound(symbol);

  if (data.bars.length === 0) {
    return {
      symbol,
      status: "no_data",
      mode,
      fetched: 0,
      added: 0,
      rejected: data.rejected,
      totalBars: before,
      message: "ผู้ให้ข้อมูลไม่ส่งแท่งราคากลับมา",
    };
  }

  upsertBars(data.bars);
  if (mode !== "incremental") setLastFullRefetch(symbol, today);

  const total = countBars(symbol);
  return {
    symbol,
    status: "ok",
    mode,
    fetched: data.bars.length,
    added: total - before,
    rejected: data.rejected,
    totalBars: total,
  };
}

/**
 * ดึงราคารายวันย้อนหลังลง price_bars
 * - ครั้งแรกย้อนหลัง `years` ปี ครั้งถัดไปดึงต่อจากแท่งล่าสุดถอยหลัง 5 วัน
 * - ทุก 30 วัน (หรือเมื่อ adjusted ถูกปรับย้อนหลัง) refetch เต็มชุดต่อ symbol
 * - symbol เดียวล้มเหลวไม่กระทบตัวอื่น แต่ rate limit/API key ผิดจะหยุดทั้งชุดแล้วรายงาน
 * - รันซ้ำได้ปลอดภัย (upsert ตาม symbol + วัน)
 */
export async function backfillPrices(
  symbols: string[],
  years = DEFAULT_BACKFILL_YEARS,
  options: BackfillOptions = {},
): Promise<BackfillReport> {
  const provider = options.provider ?? getPriceProvider();
  const now = options.now ?? new Date();
  const sleep = options.sleep ?? defaultSleep;
  const delayMs = options.delayMs ?? provider.requestDelayMs;
  const startedAt = now.toISOString();
  const today = toIsoDate(now);
  const safeYears = Number.isFinite(years) && years > 0 ? years : DEFAULT_BACKFILL_YEARS;

  const results: SymbolBackfillResult[] = [];
  let stopped: BackfillReport["stopped"] = null;

  const record = (result: SymbolBackfillResult) => {
    results.push(result);
    options.onResult?.(result);
  };

  const finish = (): BackfillReport => ({
    provider: provider.id,
    startedAt,
    finishedAt: new Date().toISOString(),
    years: safeYears,
    results,
    stopped,
  });

  const ordered = orderByStaleness(symbols);

  if (!provider.isConfigured()) {
    stopped = {
      reason: "not_configured",
      symbol: null,
      message: `ยังไม่ได้ตั้งค่า ${provider.label} API key`,
    };
    for (const symbol of ordered) {
      record({ symbol, status: "not_attempted", mode: null, fetched: 0, added: 0, rejected: 0, totalBars: countBars(symbol) });
    }
    return finish();
  }

  for (let index = 0; index < ordered.length; index += 1) {
    const symbol = ordered[index];

    if (stopped) {
      record({ symbol, status: "not_attempted", mode: null, fetched: 0, added: 0, rejected: 0, totalBars: countBars(symbol) });
      continue;
    }

    try {
      record(await backfillSymbol(symbol, provider, today, safeYears, options.forceFull ?? false));
    } catch (error) {
      const base = { symbol, mode: null, fetched: 0, added: 0, rejected: 0, totalBars: countBars(symbol) };

      if (error instanceof PriceNotFoundError) {
        markSymbolNotFound(symbol, new Date().toISOString());
        record({ ...base, status: "not_found", message: error.message });
      } else if (error instanceof PriceRateLimitError) {
        stopped = { reason: "rate_limit", symbol, message: error.message };
        record({ ...base, status: "rate_limited", message: error.message });
      } else if (error instanceof PriceAuthError) {
        stopped = { reason: "auth", symbol, message: error.message };
        record({ ...base, status: "auth_failed", message: error.message });
      } else {
        record({ ...base, status: "failed", message: errorMessage(error) });
      }
    }

    if (!stopped && index < ordered.length - 1 && delayMs > 0) await sleep(delayMs);
  }

  return finish();
}

export interface BackfillSummary {
  status: "ok" | "failed";
  detail: string;
}

/** สรุปสั้น ๆ สำหรับ JobReport: failed เมื่อหยุดกลางคัน หรือไม่มี symbol ไหนสำเร็จเลย */
export function summarizeBackfill(report: BackfillReport): BackfillSummary {
  const count = (status: SymbolBackfillStatus) =>
    report.results.filter((result) => result.status === status).length;
  const names = (status: SymbolBackfillStatus) =>
    report.results
      .filter((result) => result.status === status)
      .map((result) => result.symbol)
      .join(", ");

  const ok = count("ok");
  const parts = [`อัปเดตราคาย้อนหลัง ${ok} จาก ${report.results.length} ตัว`];
  const added = report.results.reduce((sum, result) => sum + result.added, 0);
  parts.push(`แท่งใหม่ ${added}`);

  if (count("no_data")) parts.push(`ไม่มีข้อมูล ${names("no_data")}`);
  if (count("not_found")) parts.push(`ไม่พบ symbol ${names("not_found")}`);
  if (count("failed")) parts.push(`ล้มเหลว ${names("failed")}`);

  if (report.stopped) {
    const left = count("not_attempted");
    const hint =
      report.stopped.reason === "rate_limit"
        ? `ชน rate limit หยุดที่ ${report.stopped.symbol} ยังไม่ได้ทำ ${left} ตัว รอแล้วรันซ้ำเพื่อทำต่อ`
        : report.stopped.message;
    parts.push(hint);
  }

  return {
    status: report.stopped || ok === 0 ? "failed" : "ok",
    detail: parts.join(" · "),
  };
}
