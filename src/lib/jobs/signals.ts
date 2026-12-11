import { getBars } from "@/lib/db/repositories/price-bars";
import { getCachedFundamentals } from "@/lib/db/repositories/fundamentals-cache";
import { latestQuotes } from "@/lib/db/repositories/quotes";
import { newsSince } from "@/lib/db/repositories/news";
import {
  createSignal,
  findSignalOnDate,
  previousSignalBefore,
  replaceSignal,
} from "@/lib/db/repositories/signals";
import { buildSymbolSignal } from "@/lib/analysis/signal-pipeline";
import { NEWS_WINDOW_DAYS } from "@/lib/analysis/news";
import type { SignalAction, SignalData } from "@/lib/domain/types";
import { addDays, toIsoDate } from "@/lib/iso-date";
import { getSymbolPositions } from "@/lib/portfolio/service";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from "@/config/scoring";

export type SignalJobStatus = "created" | "updated" | "unchanged" | "skipped" | "failed";

export interface SymbolSignalResult {
  symbol: string;
  status: SignalJobStatus;
  action?: SignalAction;
  confidence?: number;
  previousAction?: SignalAction | null;
  previousConfidence?: number | null;
  reason?: string;
  layers?: SignalData["layers"];
}

/** แท่งราคาที่ใช้คำนวณ (พอสำหรับ MA200 และ warm-up) */
const BARS_FOR_SIGNAL = 420;

/**
 * สร้างสัญญาณวันนี้ของแต่ละหุ้นจากข้อมูลที่เก็บไว้ (ราคา adjusted, งบ SEC, ข่าวที่วิเคราะห์แล้ว)
 * รันซ้ำในวันเดียวกัน: ข้อมูลไม่เปลี่ยน = ไม่แตะ, เปลี่ยน = แทนที่แถวของวันนั้น ไม่สร้างซ้ำ
 * symbol ที่ล้มเหลวหรือข้อมูลไม่พอไม่กระทบตัวอื่น
 */
export function generateSignals(
  symbols: string[],
  now = new Date(),
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): SymbolSignalResult[] {
  const today = toIsoDate(now);
  const unique = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))];
  const quotes = latestQuotes(unique);
  const positions = getSymbolPositions(config);
  const results: SymbolSignalResult[] = [];

  for (const symbol of unique) {
    try {
      const cached = getCachedFundamentals(symbol);
      const quote = quotes.get(symbol);
      const position = positions.get(symbol);

      const result = buildSymbolSignal({
        symbol,
        now,
        bars: getBars(symbol, { limit: BARS_FOR_SIGNAL }),
        quote: quote ? { price: quote.price, asOf: quote.asOf } : null,
        fundamentals: cached?.metrics ?? null,
        fundamentalsUnavailable: cached
          ? (cached.unavailable ?? undefined)
          : "ยังไม่เคยดึงงบจาก SEC",
        news: newsSince(symbol, addDays(today, -NEWS_WINDOW_DAYS) + "T00:00:00.000Z"),
        assetType: position?.assetType ?? "stock",
        portfolioWeight: position?.weight ?? null,
        config,
      });

      if (result.kind === "skipped") {
        results.push({ symbol, status: "skipped", reason: result.reason, layers: result.layers });
        continue;
      }

      const previous = previousSignalBefore(symbol, today);
      const existing = findSignalOnDate(symbol, today);
      const base = {
        symbol,
        action: result.signal.action,
        confidence: result.signal.confidence,
        previousAction: previous?.action ?? null,
        previousConfidence: previous?.confidence ?? null,
        layers: result.data.layers,
      };

      if (existing && existing.data?.inputHash === result.data.inputHash) {
        results.push({ ...base, status: "unchanged" });
      } else if (existing) {
        replaceSignal(existing.id, result.signal);
        results.push({ ...base, status: "updated" });
      } else {
        createSignal(result.signal);
        results.push({ ...base, status: "created" });
      }
    } catch (error) {
      results.push({
        symbol,
        status: "failed",
        reason: error instanceof Error ? error.message.slice(0, 200) : String(error),
      });
    }
  }

  return results;
}

export function summarizeSignals(results: SymbolSignalResult[]) {
  const count = (status: SignalJobStatus) => results.filter((item) => item.status === status).length;
  const skipped = results.filter((item) => item.status === "skipped");
  const failed = results.filter((item) => item.status === "failed");

  const parts = [
    `สัญญาณ: สร้างใหม่ ${count("created")} · อัปเดต ${count("updated")} · ไม่เปลี่ยน ${count("unchanged")}`,
  ];
  if (skipped.length > 0) {
    parts.push(`ข้อมูลไม่พอ ${skipped.map((item) => item.symbol).join(", ")}`);
  }
  if (failed.length > 0) {
    parts.push(`ล้มเหลว ${failed.map((item) => item.symbol).join(", ")}`);
  }

  const made = count("created") + count("updated") + count("unchanged");
  return {
    status: results.length > 0 && made === 0 && failed.length === results.length ? ("failed" as const) : ("ok" as const),
    detail: parts.join(" · "),
  };
}
