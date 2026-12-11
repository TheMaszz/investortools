import { extractSecMetrics, isFreshEnough } from "@/lib/analysis/sec-facts";
import {
  getCachedFundamentals,
  setCachedFundamentals,
} from "@/lib/db/repositories/fundamentals-cache";
import {
  fetchCompanyFacts,
  fetchTickerMap,
  secThrottle,
  toSecTicker,
  type CompanyFacts,
  type SecCompany,
} from "@/lib/providers/sec-edgar";

/** งบเปลี่ยนไม่บ่อย: ตัวเลขที่สกัดแล้วใช้ซ้ำได้ตามอายุนี้ */
export const FUNDAMENTALS_TTL_DAYS = 7;
/** symbol ที่ไม่มีงบใน SEC (ETF) ลองใหม่ช้ากว่า */
export const UNAVAILABLE_TTL_DAYS = 30;

export type FundamentalsStatus = "refreshed" | "cached" | "unavailable" | "failed";

export interface SymbolFundamentalsResult {
  symbol: string;
  status: FundamentalsStatus;
  message?: string;
}

export interface FundamentalsOptions {
  now?: Date;
  tickerMap?: () => Promise<Map<string, SecCompany>>;
  companyFacts?: (cik: string) => Promise<CompanyFacts>;
  throttle?: () => Promise<unknown>;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * อัปเดตตัวเลขพื้นฐานจาก SEC companyfacts ลง cache ต่อ symbol
 * - ใช้ cache ถ้ายังไม่หมดอายุ (ไม่ยิง SEC)
 * - ETF/กองทุนไม่มีใน company_tickers.json จึงบันทึกว่า "ไม่มีงบ" พร้อมเหตุผล
 * - symbol ที่ล้มเหลวคง cache เดิมไว้ และไม่ทำให้ตัวอื่นล้ม
 */
export async function refreshFundamentals(
  symbols: string[],
  options: FundamentalsOptions = {},
): Promise<SymbolFundamentalsResult[]> {
  const now = options.now ?? new Date();
  const loadTickers = options.tickerMap ?? fetchTickerMap;
  const loadFacts = options.companyFacts ?? fetchCompanyFacts;
  const throttle = options.throttle ?? (() => secThrottle());

  const results: SymbolFundamentalsResult[] = [];
  const stale: string[] = [];

  for (const symbol of [...new Set(symbols.map((item) => item.toUpperCase()))]) {
    const cached = getCachedFundamentals(symbol);
    const ttl = cached?.metrics ? FUNDAMENTALS_TTL_DAYS : UNAVAILABLE_TTL_DAYS;
    if (cached && isFreshEnough(cached.fetchedAt, now, ttl)) {
      results.push({ symbol, status: "cached" });
    } else {
      stale.push(symbol);
    }
  }

  if (stale.length === 0) return results;

  let tickers: Map<string, SecCompany>;
  try {
    tickers = await loadTickers();
  } catch (error) {
    for (const symbol of stale) {
      results.push({ symbol, status: "failed", message: `โหลดรายชื่อบริษัทจาก SEC ไม่ได้: ${errorMessage(error)}` });
    }
    return results;
  }

  for (const symbol of stale) {
    const company = tickers.get(toSecTicker(symbol));
    if (!company) {
      setCachedFundamentals(symbol, {
        fetchedAt: now.toISOString(),
        cik: null,
        metrics: null,
        unavailable: "ไม่พบใน SEC company_tickers (ETF/กองทุนไม่มีงบ XBRL)",
      });
      results.push({ symbol, status: "unavailable", message: "ไม่มีงบใน SEC" });
      continue;
    }

    try {
      const facts = await loadFacts(company.cik);
      const metrics = extractSecMetrics(facts, company.cik, now);
      setCachedFundamentals(symbol, {
        fetchedAt: now.toISOString(),
        cik: company.cik,
        metrics: metrics.revenueTtm != null ? metrics : null,
        unavailable: metrics.revenueTtm != null ? null : (metrics.missing[0] ?? "สกัดตัวเลขงบไม่ได้"),
      });
      results.push({ symbol, status: "refreshed" });
    } catch (error) {
      results.push({ symbol, status: "failed", message: errorMessage(error).slice(0, 200) });
    }
    await throttle();
  }

  return results;
}

export function summarizeFundamentals(results: SymbolFundamentalsResult[]) {
  const count = (status: FundamentalsStatus) => results.filter((item) => item.status === status).length;
  const failed = results.filter((item) => item.status === "failed");
  const parts = [
    `งบจาก SEC: อัปเดต ${count("refreshed")} · ใช้ cache ${count("cached")} · ไม่มีงบ ${count("unavailable")}`,
  ];
  if (failed.length > 0) {
    parts.push(`ล้มเหลว ${failed.map((item) => item.symbol).join(", ")}`);
  }
  // ล้มเหลวทั้งหมดจึงถือว่า failed ส่วนบางตัวแค่รายงาน เพราะ cache เดิมยังใช้ได้
  const allFailed = results.length > 0 && failed.length === results.length;
  return { status: allFailed ? ("failed" as const) : ("ok" as const), detail: parts.join(" · ") };
}
