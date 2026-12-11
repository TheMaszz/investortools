import { latestQuotes, quoteHistory } from "@/lib/db/repositories/quotes";
import { listHoldings } from "@/lib/db/repositories/holdings";
import { latestSignals } from "@/lib/db/repositories/signals";
import { positionWeightCap } from "@/lib/scoring/score";
import type { ScoringConfig } from "@/config/scoring";
import type {
  AssetType,
  PortfolioSummary,
  Position,
  SectorAllocation,
} from "@/lib/domain/types";

export function getPortfolioSummary(): PortfolioSummary {
  const holdings = listHoldings();
  const symbols = [...new Set(holdings.map((holding) => holding.symbol))];
  const quotes = latestQuotes(symbols);
  const signals = latestSignals(symbols);

  const positions: Position[] = holdings.map((holding) => {
    const quote = quotes.get(holding.symbol) ?? null;
    const signal = signals.get(holding.symbol) ?? null;
    const price = quote?.price ?? holding.avgCost;
    const marketValue = price * holding.shares;
    const costBasis = holding.avgCost * holding.shares;
    const pnl = marketValue - costBasis;
    const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;

    return {
      ...holding,
      quote,
      signal,
      marketValue,
      costBasis,
      pnl,
      pnlPct,
      weight: 0,
    };
  });

  const marketValue = positions.reduce((sum, position) => sum + position.marketValue, 0);
  const costBasis = positions.reduce((sum, position) => sum + position.costBasis, 0);

  let dayChange = 0;
  for (const position of positions) {
    const quote = position.quote;
    if (!quote || quote.price <= 0) continue;
    const previousClose = quote.price / (1 + quote.changePct / 100);
    dayChange += (quote.price - previousClose) * position.shares;
  }

  for (const position of positions) {
    position.weight = marketValue > 0 ? position.marketValue / marketValue : 0;
  }

  const sorted = [...positions].sort((a, b) => b.weight - a.weight);
  const top = sorted[0] ?? null;

  const sectorTotals = new Map<string, { value: number; onlyBroadEtf: boolean }>();
  for (const position of positions) {
    const sector = position.sector?.trim() || "ไม่ระบุ";
    const previous = sectorTotals.get(sector);
    sectorTotals.set(sector, {
      value: (previous?.value ?? 0) + position.marketValue,
      onlyBroadEtf: (previous?.onlyBroadEtf ?? true) && position.assetType === "etf",
    });
  }

  const sectors: SectorAllocation[] = [...sectorTotals.entries()]
    .map(([sector, { value, onlyBroadEtf }]) => ({
      sector,
      value,
      weight: marketValue > 0 ? value / marketValue : 0,
      exemptFromSectorLimit: onlyBroadEtf,
    }))
    .sort((a, b) => b.value - a.value);

  const pnl = marketValue - costBasis;
  const previousValue = marketValue - dayChange;

  return {
    positions: sorted,
    marketValue,
    costBasis,
    pnl,
    pnlPct: costBasis > 0 ? (pnl / costBasis) * 100 : 0,
    dayChange,
    dayChangePct: previousValue > 0 ? (dayChange / previousValue) * 100 : 0,
    topWeight: top?.weight ?? 0,
    topSymbol: top?.symbol ?? null,
    sectors,
  };
}

export interface SymbolPosition {
  assetType: AssetType;
  /** สัดส่วนของ symbol นี้ในมูลค่าพอร์ต 0 ถึง 1 (รวมทุกล็อต) */
  weight: number;
}

/**
 * ประเภทสินทรัพย์และสัดส่วนในพอร์ตต่อ symbol สำหรับสร้างสัญญาณ
 * ถ้า symbol เดียวกันมีหลายล็อตที่ประเภทไม่ตรงกัน ใช้ประเภทที่เพดานต่ำกว่า (ระมัดระวังกว่า)
 */
export function getSymbolPositions(config?: ScoringConfig): Map<string, SymbolPosition> {
  const result = new Map<string, SymbolPosition>();
  for (const position of getPortfolioSummary().positions) {
    const previous = result.get(position.symbol);
    const types = previous ? [previous.assetType, position.assetType] : [position.assetType];
    result.set(position.symbol, {
      assetType: types.reduce((a, b) =>
        positionWeightCap(a, config) <= positionWeightCap(b, config) ? a : b,
      ),
      weight: (previous?.weight ?? 0) + position.weight,
    });
  }
  return result;
}

export function getPosition(symbol: string): Position | null {
  const summary = getPortfolioSummary();
  return (
    summary.positions.find(
      (position) => position.symbol.toUpperCase() === symbol.toUpperCase(),
    ) ?? null
  );
}

export interface PortfolioValuePoint {
  date: string;
  value: number;
}

/**
 * มูลค่าพอร์ตย้อนหลังตามจำนวนหุ้นปัจจุบัน ใช้ดูแนวโน้ม ไม่ใช่ผลตอบแทนจริง
 * ของพอร์ตที่ซื้อขายระหว่างทาง
 */
export function getPortfolioValueSeries(days = 60): PortfolioValuePoint[] {
  const holdings = listHoldings();
  if (holdings.length === 0) return [];

  const symbols = [...new Set(holdings.map((holding) => holding.symbol))];
  const histories = new Map<string, { asOf: string; price: number }[]>();
  const dates = new Set<string>();

  for (const symbol of symbols) {
    const history = quoteHistory(symbol, days).map((quote) => ({
      asOf: quote.asOf.slice(0, 10),
      price: quote.price,
    }));
    histories.set(symbol, history);
    for (const point of history) dates.add(point.asOf);
  }

  const sortedDates = [...dates].sort();
  const pointer = new Map<string, number>();
  const latestPrice = new Map<string, number>();
  const points: PortfolioValuePoint[] = [];

  for (const date of sortedDates) {
    for (const symbol of symbols) {
      const history = histories.get(symbol) ?? [];
      let index = pointer.get(symbol) ?? 0;
      while (index < history.length && history[index].asOf <= date) {
        latestPrice.set(symbol, history[index].price);
        index += 1;
      }
      pointer.set(symbol, index);
    }

    let value = 0;
    for (const holding of holdings) {
      const price = latestPrice.get(holding.symbol);
      if (price != null) value += price * holding.shares;
    }
    if (value > 0) points.push({ date, value });
  }

  return points;
}
