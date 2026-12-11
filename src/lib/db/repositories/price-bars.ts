import { getDb } from "../client";
import { deleteSetting, getSetting, setSetting } from "./settings";
import type { PriceBar } from "@/lib/domain/types";

interface PriceBarRow {
  symbol: string;
  bar_date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adj_open: number;
  adj_high: number;
  adj_low: number;
  adj_close: number;
  volume: number;
  source: string;
}

function mapBar(row: PriceBarRow): PriceBar {
  return {
    symbol: row.symbol,
    date: row.bar_date,
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    adjOpen: row.adj_open,
    adjHigh: row.adj_high,
    adjLow: row.adj_low,
    adjClose: row.adj_close,
    volume: row.volume,
    source: row.source,
  };
}

/** เขียนทั้งชุดใน transaction เดียว รันซ้ำแล้วแถวไม่เพิ่ม (PK symbol + bar_date) */
export function upsertBars(bars: PriceBar[]): number {
  if (bars.length === 0) return 0;
  const db = getDb();
  const statement = db.prepare(
    `INSERT OR REPLACE INTO price_bars (
       symbol, bar_date, open, high, low, close,
       adj_open, adj_high, adj_low, adj_close, volume, source
     ) VALUES (
       @symbol, @date, @open, @high, @low, @close,
       @adjOpen, @adjHigh, @adjLow, @adjClose, @volume, @source
     )`,
  );

  const write = db.transaction((items: PriceBar[]) => {
    for (const bar of items) {
      statement.run({ ...bar, symbol: bar.symbol.toUpperCase() });
    }
    return items.length;
  });
  return write(bars);
}

export function lastBarDate(symbol: string): string | null {
  const row = getDb()
    .prepare("SELECT MAX(bar_date) AS d FROM price_bars WHERE symbol = ?")
    .get(symbol.toUpperCase()) as { d: string | null };
  return row.d;
}

export function firstBarDate(symbol: string): string | null {
  const row = getDb()
    .prepare("SELECT MIN(bar_date) AS d FROM price_bars WHERE symbol = ?")
    .get(symbol.toUpperCase()) as { d: string | null };
  return row.d;
}

export function countBars(symbol: string): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS n FROM price_bars WHERE symbol = ?")
    .get(symbol.toUpperCase()) as { n: number };
  return row.n;
}

export interface GetBarsOptions {
  /** จำนวนแท่งล่าสุดที่ต้องการ (ไม่ระบุ = ทั้งหมด) */
  limit?: number;
  /** YYYY-MM-DD เริ่มตั้งแต่วันนี้ (รวมวันนี้) */
  from?: string;
}

/** คืนแท่งเรียงเก่า → ใหม่เสมอ */
export function getBars(symbol: string, options: GetBarsOptions = {}): PriceBar[] {
  const db = getDb();
  const upper = symbol.toUpperCase();
  const from = options.from ?? "0000-00-00";

  const rows = (
    options.limit != null
      ? db
          .prepare(
            `SELECT * FROM (
               SELECT * FROM price_bars
               WHERE symbol = ? AND bar_date >= ?
               ORDER BY bar_date DESC LIMIT ?
             ) ORDER BY bar_date ASC`,
          )
          .all(upper, from, Math.max(0, Math.floor(options.limit)))
      : db
          .prepare(
            `SELECT * FROM price_bars
             WHERE symbol = ? AND bar_date >= ?
             ORDER BY bar_date ASC`,
          )
          .all(upper, from)
  ) as PriceBarRow[];

  return rows.map(mapBar);
}

/* สถานะ backfill รายตัว เก็บใน app_settings (ไม่เพิ่มตาราง) */

const fullRefetchKey = (symbol: string) => `prices:full_refetch:${symbol.toUpperCase()}`;
const notFoundKey = (symbol: string) => `prices:not_found:${symbol.toUpperCase()}`;

/** วันที่ (YYYY-MM-DD) ที่ refetch เต็มชุดล่าสุด */
export function getLastFullRefetch(symbol: string): string | null {
  return getSetting(fullRefetchKey(symbol));
}

export function setLastFullRefetch(symbol: string, date: string): void {
  setSetting(fullRefetchKey(symbol), date);
}

export function markSymbolNotFound(symbol: string, at: string): void {
  setSetting(notFoundKey(symbol), at);
}

export function clearSymbolNotFound(symbol: string): void {
  deleteSetting(notFoundKey(symbol));
}

export function isSymbolMarkedNotFound(symbol: string): boolean {
  return getSetting(notFoundKey(symbol)) != null;
}

/** แท่งล่าสุดที่วันที่ <= date (ไม่มี = null) */
export function getBarOnOrBefore(symbol: string, date: string): PriceBar | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM price_bars WHERE symbol = ? AND bar_date <= ? ORDER BY bar_date DESC LIMIT 1",
    )
    .get(symbol.toUpperCase(), date) as PriceBarRow | undefined;
  return row ? mapBar(row) : null;
}

/** แท่งแรกที่วันที่ >= date (ไม่มี = null) */
export function getBarOnOrAfter(symbol: string, date: string): PriceBar | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM price_bars WHERE symbol = ? AND bar_date >= ? ORDER BY bar_date ASC LIMIT 1",
    )
    .get(symbol.toUpperCase(), date) as PriceBarRow | undefined;
  return row ? mapBar(row) : null;
}
