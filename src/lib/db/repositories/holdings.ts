import { getDb } from "../client";
import type { AssetType, Holding } from "@/lib/domain/types";

interface HoldingRow {
  id: number;
  symbol: string;
  asset_type: "stock" | "etf";
  etf_scope: "broad" | "sector";
  shares: number;
  avg_cost: number;
  currency: string;
  sector: string | null;
  account: string | null;
  opened_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NewHoldingInput {
  symbol: string;
  assetType?: AssetType;
  shares: number;
  avgCost: number;
  currency?: string;
  sector?: string | null;
  account?: string | null;
  openedAt?: string | null;
  notes?: string | null;
}

/** asset_type + etf_scope (สองคอลัมน์ในฐานข้อมูล) ↔ AssetType สามแบบในโค้ด */
function fromColumns(row: HoldingRow): AssetType {
  if (row.asset_type !== "etf") return "stock";
  return row.etf_scope === "sector" ? "etf_sector" : "etf";
}

function toColumns(assetType: AssetType) {
  return {
    assetType: assetType === "stock" ? "stock" : "etf",
    etfScope: assetType === "etf_sector" ? "sector" : "broad",
  };
}

function mapHolding(row: HoldingRow): Holding {
  return {
    id: row.id,
    symbol: row.symbol,
    assetType: fromColumns(row),
    shares: row.shares,
    avgCost: row.avg_cost,
    currency: row.currency,
    sector: row.sector,
    account: row.account,
    openedAt: row.opened_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listHoldings(): Holding[] {
  const rows = getDb()
    .prepare("SELECT * FROM holdings ORDER BY symbol ASC, id ASC")
    .all() as HoldingRow[];
  return rows.map(mapHolding);
}

export function getHolding(id: number): Holding | null {
  const row = getDb().prepare("SELECT * FROM holdings WHERE id = ?").get(id) as
    | HoldingRow
    | undefined;
  return row ? mapHolding(row) : null;
}

export function listHoldingSymbols(): string[] {
  const rows = getDb()
    .prepare("SELECT DISTINCT symbol FROM holdings ORDER BY symbol")
    .all() as { symbol: string }[];
  return rows.map((row) => row.symbol);
}

export function createHolding(input: NewHoldingInput): Holding {
  const result = getDb()
    .prepare(
      `INSERT INTO holdings (symbol, asset_type, etf_scope, shares, avg_cost, currency, sector, account, opened_at, notes)
       VALUES (@symbol, @assetType, @etfScope, @shares, @avgCost, @currency, @sector, @account, @openedAt, @notes)`,
    )
    .run({
      symbol: input.symbol.trim().toUpperCase(),
      ...toColumns(input.assetType ?? "stock"),
      shares: input.shares,
      avgCost: input.avgCost,
      currency: input.currency ?? "USD",
      sector: input.sector ?? null,
      account: input.account ?? null,
      openedAt: input.openedAt ?? null,
      notes: input.notes ?? null,
    });

  const created = getHolding(Number(result.lastInsertRowid));
  if (!created) throw new Error("สร้างรายการหุ้นไม่สำเร็จ");
  return created;
}

export function updateHolding(
  id: number,
  input: Partial<Omit<NewHoldingInput, "symbol">>,
): Holding | null {
  const current = getHolding(id);
  if (!current) return null;

  getDb()
    .prepare(
      `UPDATE holdings
       SET asset_type = @assetType,
           etf_scope = @etfScope,
           shares = @shares,
           avg_cost = @avgCost,
           sector = @sector,
           account = @account,
           opened_at = @openedAt,
           notes = @notes,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       WHERE id = @id`,
    )
    .run({
      id,
      ...toColumns(input.assetType ?? current.assetType),
      shares: input.shares ?? current.shares,
      avgCost: input.avgCost ?? current.avgCost,
      sector: input.sector === undefined ? current.sector : input.sector,
      account: input.account === undefined ? current.account : input.account,
      openedAt: input.openedAt === undefined ? current.openedAt : input.openedAt,
      notes: input.notes === undefined ? current.notes : input.notes,
    });

  return getHolding(id);
}

export function removeHolding(id: number): boolean {
  return getDb().prepare("DELETE FROM holdings WHERE id = ?").run(id).changes > 0;
}
