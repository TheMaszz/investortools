import { getBars, isSymbolMarkedNotFound } from "@/lib/db/repositories/price-bars";
import { assessPriceHealth, type PriceHealth } from "@/lib/analysis/price-health";
import { toIsoDate } from "@/lib/iso-date";

/** ตรวจคุณภาพราคาย้อนหลังของแต่ละ symbol จากข้อมูลที่เก็บใน price_bars */
export function getPriceHealth(symbols: string[], today = toIsoDate(new Date())): PriceHealth[] {
  return [...new Set(symbols.map((symbol) => symbol.toUpperCase()))].map((symbol) =>
    assessPriceHealth(symbol, getBars(symbol), {
      today,
      notFound: isSymbolMarkedNotFound(symbol),
    }),
  );
}
