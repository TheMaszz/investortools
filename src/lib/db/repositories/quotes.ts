import { getDb } from "../client";
import type { Quote } from "@/lib/domain/types";

interface QuoteRow {
  symbol: string;
  as_of: string;
  price: number;
  change_pct: number;
}

function mapQuote(row: QuoteRow): Quote {
  return {
    symbol: row.symbol,
    asOf: row.as_of,
    price: row.price,
    changePct: row.change_pct,
  };
}

export function latestQuotes(symbols: string[]): Map<string, Quote> {
  if (symbols.length === 0) return new Map();
  const placeholders = symbols.map(() => "?").join(",");

  const rows = getDb()
    .prepare(
      `SELECT q.*
       FROM quotes q
       JOIN (
         SELECT symbol, MAX(as_of) AS as_of
         FROM quotes
         WHERE symbol IN (${placeholders})
         GROUP BY symbol
       ) latest ON latest.symbol = q.symbol AND latest.as_of = q.as_of`,
    )
    .all(...symbols) as QuoteRow[];

  return new Map(rows.map((row) => [row.symbol, mapQuote(row)]));
}

export function quoteHistory(symbol: string, limit = 120): Quote[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM (
         SELECT * FROM quotes WHERE symbol = ? ORDER BY as_of DESC LIMIT ?
       ) ORDER BY as_of ASC`,
    )
    .all(symbol, limit) as QuoteRow[];
  return rows.map(mapQuote);
}

/** Timestamp of the newest stored quote, used to flag stale data in the UI. */
export function latestQuoteTimestamp(): string | null {
  const row = getDb()
    .prepare("SELECT MAX(as_of) AS as_of FROM quotes")
    .get() as { as_of: string | null } | undefined;
  return row?.as_of ?? null;
}

export function upsertQuote(input: {
  symbol: string;
  asOf: string;
  price: number;
  changePct?: number;
}): void {
  getDb()
    .prepare(
      `INSERT INTO quotes (symbol, as_of, price, change_pct)
       VALUES (@symbol, @asOf, @price, @changePct)
       ON CONFLICT(symbol, as_of) DO UPDATE SET
         price = excluded.price,
         change_pct = excluded.change_pct`,
    )
    .run({
      symbol: input.symbol.toUpperCase(),
      asOf: input.asOf,
      price: input.price,
      changePct: input.changePct ?? 0,
    });
}
