import { getDb } from "../client";

export interface AnalysisRecord {
  symbol: string;
  asOf: string;
  kind: "news" | "thesis" | "earnings" | "signal";
  provider: string;
  model: string | null;
  inputHash: string | null;
  output: unknown;
}

export function recordAnalysis(record: AnalysisRecord): void {
  getDb()
    .prepare(
      `INSERT INTO analyses (symbol, as_of, kind, provider, model, input_hash, output)
       VALUES (@symbol, @asOf, @kind, @provider, @model, @inputHash, @output)`,
    )
    .run({
      symbol: record.symbol.toUpperCase(),
      asOf: record.asOf,
      kind: record.kind,
      provider: record.provider,
      model: record.model,
      inputHash: record.inputHash,
      output: JSON.stringify(record.output),
    });
}

export interface CachedAnalysis {
  provider: string;
  model: string | null;
  output: unknown;
}

/** ผลวิเคราะห์ที่เคยทำไว้กับ input เดียวกัน (hash เดียวกัน) ใช้เป็นแคชเพื่อไม่เรียก AI ซ้ำ */
export function findCachedAnalysis(
  kind: AnalysisRecord["kind"],
  inputHash: string,
): CachedAnalysis | null {
  const row = getDb()
    .prepare(
      `SELECT provider, model, output FROM analyses
       WHERE kind = ? AND input_hash = ?
       ORDER BY id DESC LIMIT 1`,
    )
    .get(kind, inputHash) as { provider: string; model: string | null; output: string } | undefined;
  if (!row) return null;

  try {
    return { provider: row.provider, model: row.model, output: JSON.parse(row.output) };
  } catch {
    return null;
  }
}

export function listAnalyses(symbol: string, limit = 10) {
  return getDb()
    .prepare(
      `SELECT id, symbol, as_of, kind, provider, model, output, created_at
       FROM analyses
       WHERE symbol = ?
       ORDER BY as_of DESC, id DESC
       LIMIT ?`,
    )
    .all(symbol.toUpperCase(), limit);
}
