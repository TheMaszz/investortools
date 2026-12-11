import { getDb } from "../client";
import type {
  LayerKey,
  LayerScores,
  Signal,
  SignalAction,
  SignalData,
  SignalOutcome,
  SignalScores,
} from "@/lib/domain/types";

interface SignalRow {
  id: number;
  symbol: string;
  as_of: string;
  action: SignalAction;
  confidence: number;
  price_at_signal: number | null;
  buy_zone_low: number | null;
  buy_zone_high: number | null;
  target: number | null;
  stop: number | null;
  score_fundamentals: number;
  score_valuation: number;
  score_news: number;
  score_technical: number;
  entry_reasons: string;
  risk_reasons: string;
  summary: string | null;
  model: string | null;
  data_json: string | null;
  created_at: string;
}

interface OutcomeRow {
  signal_id: number;
  horizon_days: number;
  checked_at: string;
  price: number;
  return_pct: number;
  benchmark_return_pct: number | null;
  start_date: string | null;
  end_date: string | null;
}

function parseStringArray(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function parseSignalData(value: string | null): SignalData | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<SignalData> | null;
    return parsed && parsed.version === 1 && Array.isArray(parsed.reasons) ? (parsed as SignalData) : null;
  } catch {
    return null;
  }
}

function mapOutcome(row: OutcomeRow): SignalOutcome {
  return {
    signalId: row.signal_id,
    horizonDays: row.horizon_days,
    checkedAt: row.checked_at,
    price: row.price,
    returnPct: row.return_pct,
    benchmarkReturnPct: row.benchmark_return_pct,
    startDate: row.start_date,
    endDate: row.end_date,
  };
}

function mapSignal(row: SignalRow): Signal {
  const data = parseSignalData(row.data_json);
  // คอลัมน์คะแนนเป็น NOT NULL จึงเก็บ 50 แทนชั้นที่ไม่ได้ให้คะแนน ตอนอ่านต้องคืน null ไม่ให้ดูเป็นคะแนนจริง
  const scoreOf = (stored: number, key: LayerKey) => {
    const status = data?.layers[key]?.status;
    return status === "none" || status === "skipped" ? null : stored;
  };
  const scores: SignalScores = {
    fundamentals: scoreOf(row.score_fundamentals, "fundamentals"),
    valuation: scoreOf(row.score_valuation, "valuation"),
    news: scoreOf(row.score_news, "news"),
    technical: scoreOf(row.score_technical, "technical"),
  };

  return {
    id: row.id,
    symbol: row.symbol,
    asOf: row.as_of,
    action: row.action,
    confidence: row.confidence,
    priceAtSignal: row.price_at_signal,
    buyZoneLow: row.buy_zone_low,
    buyZoneHigh: row.buy_zone_high,
    target: row.target,
    stop: row.stop,
    scores,
    entryReasons: parseStringArray(row.entry_reasons),
    riskReasons: parseStringArray(row.risk_reasons),
    summary: row.summary,
    model: row.model,
    data,
    createdAt: row.created_at,
  };
}

export function latestSignals(symbols: string[]): Map<string, Signal> {
  if (symbols.length === 0) return new Map();
  const placeholders = symbols.map(() => "?").join(",");

  const rows = getDb()
    .prepare(
      `SELECT s.*
       FROM signals s
       JOIN (
         SELECT symbol, MAX(as_of) AS as_of
         FROM signals
         WHERE symbol IN (${placeholders})
         GROUP BY symbol
       ) latest ON latest.symbol = s.symbol AND latest.as_of = s.as_of`,
    )
    .all(...symbols) as SignalRow[];

  return new Map(rows.map((row) => [row.symbol, mapSignal(row)]));
}

export function latestSignalForSymbol(symbol: string): Signal | null {
  const row = getDb()
    .prepare("SELECT * FROM signals WHERE symbol = ? ORDER BY as_of DESC LIMIT 1")
    .get(symbol) as SignalRow | undefined;
  return row ? mapSignal(row) : null;
}

export function listRecentSignals(limit = 20): Signal[] {
  const rows = getDb()
    .prepare("SELECT * FROM signals ORDER BY as_of DESC, id DESC LIMIT ?")
    .all(limit) as SignalRow[];
  return rows.map(mapSignal);
}

export interface JournalEntry {
  signal: Signal;
  outcomes: SignalOutcome[];
}

export function listSignalJournal(limit = 40, symbol?: string): JournalEntry[] {
  const db = getDb();
  const rows = (
    symbol
      ? db
          .prepare(
            "SELECT * FROM signals WHERE symbol = ? ORDER BY as_of DESC, id DESC LIMIT ?",
          )
          .all(symbol.toUpperCase(), limit)
      : db.prepare("SELECT * FROM signals ORDER BY as_of DESC, id DESC LIMIT ?").all(limit)
  ) as SignalRow[];

  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(",");
  const outcomeRows = db
    .prepare(`SELECT * FROM signal_outcomes WHERE signal_id IN (${placeholders})`)
    .all(...ids) as OutcomeRow[];

  const bySignal = new Map<number, SignalOutcome[]>();
  for (const row of outcomeRows) {
    const list = bySignal.get(row.signal_id) ?? [];
    list.push(mapOutcome(row));
    bySignal.set(row.signal_id, list);
  }

  return rows.map((row) => ({
    signal: mapSignal(row),
    outcomes: (bySignal.get(row.id) ?? []).sort((a, b) => a.horizonDays - b.horizonDays),
  }));
}

/** scores ที่เขียนลง DB: ชั้นที่ไม่ได้ให้คะแนนใส่ 50 เป็นค่า placeholder (สถานะจริงอยู่ใน data.layers) */
export interface NewSignalInput {
  symbol: string;
  asOf: string;
  action: SignalAction;
  confidence: number;
  priceAtSignal?: number | null;
  buyZoneLow?: number | null;
  buyZoneHigh?: number | null;
  target?: number | null;
  stop?: number | null;
  scores: LayerScores;
  entryReasons: string[];
  riskReasons: string[];
  summary?: string | null;
  model?: string | null;
  data?: SignalData | null;
}

function signalParams(input: NewSignalInput) {
  return {
    symbol: input.symbol.toUpperCase(),
    asOf: input.asOf,
    action: input.action,
    confidence: input.confidence,
    priceAtSignal: input.priceAtSignal ?? null,
    buyZoneLow: input.buyZoneLow ?? null,
    buyZoneHigh: input.buyZoneHigh ?? null,
    target: input.target ?? null,
    stop: input.stop ?? null,
    fundamentals: input.scores.fundamentals,
    valuation: input.scores.valuation,
    news: input.scores.news,
    technical: input.scores.technical,
    entryReasons: JSON.stringify(input.entryReasons),
    riskReasons: JSON.stringify(input.riskReasons),
    summary: input.summary ?? null,
    model: input.model ?? null,
    data: input.data ? JSON.stringify(input.data) : null,
  };
}

export function createSignal(input: NewSignalInput): Signal {
  const result = getDb()
    .prepare(
      `INSERT INTO signals (
         symbol, as_of, action, confidence, price_at_signal,
         buy_zone_low, buy_zone_high, target, stop,
         score_fundamentals, score_valuation, score_news, score_technical,
         entry_reasons, risk_reasons, summary, model, data_json
       ) VALUES (
         @symbol, @asOf, @action, @confidence, @priceAtSignal,
         @buyZoneLow, @buyZoneHigh, @target, @stop,
         @fundamentals, @valuation, @news, @technical,
         @entryReasons, @riskReasons, @summary, @model, @data
       )`,
    )
    .run(signalParams(input));

  const created = getDb()
    .prepare("SELECT * FROM signals WHERE id = ?")
    .get(Number(result.lastInsertRowid)) as SignalRow;
  return mapSignal(created);
}

/** แทนที่เนื้อหาของสัญญาณวันเดียวกัน (รันงานซ้ำในวันเดียวแล้วข้อมูลเปลี่ยน) โดยไม่สร้างแถวซ้ำ */
export function replaceSignal(id: number, input: NewSignalInput): Signal {
  getDb()
    .prepare(
      `UPDATE signals SET
         as_of = @asOf, action = @action, confidence = @confidence,
         price_at_signal = @priceAtSignal,
         buy_zone_low = @buyZoneLow, buy_zone_high = @buyZoneHigh,
         target = @target, stop = @stop,
         score_fundamentals = @fundamentals, score_valuation = @valuation,
         score_news = @news, score_technical = @technical,
         entry_reasons = @entryReasons, risk_reasons = @riskReasons,
         summary = @summary, model = @model, data_json = @data
       WHERE id = @id`,
    )
    .run({ ...signalParams(input), id });

  const row = getDb().prepare("SELECT * FROM signals WHERE id = ?").get(id) as SignalRow;
  return mapSignal(row);
}

/** สัญญาณของ symbol ในวัน UTC ที่ระบุ (YYYY-MM-DD) ล่าสุดก่อน */
export function findSignalOnDate(symbol: string, date: string): Signal | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM signals WHERE symbol = ? AND substr(as_of, 1, 10) = ? ORDER BY id DESC LIMIT 1",
    )
    .get(symbol.toUpperCase(), date) as SignalRow | undefined;
  return row ? mapSignal(row) : null;
}

/** สัญญาณล่าสุดของ symbol ที่ออกก่อนวันที่ระบุ ใช้เทียบว่าสัญญาณเปลี่ยนจากครั้งก่อนไหม */
export function previousSignalBefore(symbol: string, date: string): Signal | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM signals WHERE symbol = ? AND substr(as_of, 1, 10) < ? ORDER BY as_of DESC, id DESC LIMIT 1",
    )
    .get(symbol.toUpperCase(), date) as SignalRow | undefined;
  return row ? mapSignal(row) : null;
}

export interface AddOutcomeInput {
  signalId: number;
  horizonDays: number;
  checkedAt: string;
  price: number;
  returnPct: number;
  benchmarkReturnPct?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}

export function addSignalOutcome(input: AddOutcomeInput): void {
  getDb()
    .prepare(
      `INSERT INTO signal_outcomes (
         signal_id, horizon_days, checked_at, price, return_pct,
         benchmark_return_pct, start_date, end_date
       ) VALUES (
         @signalId, @horizonDays, @checkedAt, @price, @returnPct,
         @benchmarkReturnPct, @startDate, @endDate
       )
       ON CONFLICT(signal_id, horizon_days) DO UPDATE SET
         checked_at = excluded.checked_at,
         price = excluded.price,
         return_pct = excluded.return_pct,
         benchmark_return_pct = excluded.benchmark_return_pct,
         start_date = excluded.start_date,
         end_date = excluded.end_date`,
    )
    .run({
      ...input,
      benchmarkReturnPct: input.benchmarkReturnPct ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
    });
}

/** สัญญาณทั้งหมดที่ยังขาดผลที่จุดตรวจอย่างน้อยหนึ่งจุด พร้อมจุดที่ขาด */
export function listSignalsMissingOutcomes(
  horizons: readonly number[],
): { signal: Signal; missing: number[] }[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM signals ORDER BY as_of ASC, id ASC").all() as SignalRow[];
  const outcomeRows = db.prepare("SELECT signal_id, horizon_days FROM signal_outcomes").all() as {
    signal_id: number;
    horizon_days: number;
  }[];

  const done = new Map<number, Set<number>>();
  for (const row of outcomeRows) {
    const set = done.get(row.signal_id) ?? new Set<number>();
    set.add(row.horizon_days);
    done.set(row.signal_id, set);
  }

  return rows
    .map((row) => ({
      signal: mapSignal(row),
      missing: horizons.filter((horizon) => !done.get(row.id)?.has(horizon)),
    }))
    .filter((item) => item.missing.length > 0);
}

export interface TrackRecordRow {
  signalId: number;
  symbol: string;
  action: SignalAction;
  confidence: number;
  horizonDays: number;
  returnPct: number;
  benchmarkReturnPct: number | null;
}

/** ทุกคู่ (สัญญาณ, จุดตรวจ) ที่มีผลแล้ว ใช้คำนวณสถิติสมุดสัญญาณจากข้อมูลทั้งหมด ไม่ใช่แค่ที่แสดงในตาราง */
export function listTrackRecords(): TrackRecordRow[] {
  const rows = getDb()
    .prepare(
      `SELECT s.id AS signal_id, s.symbol, s.action, s.confidence,
              o.horizon_days, o.return_pct, o.benchmark_return_pct
       FROM signal_outcomes o
       JOIN signals s ON s.id = o.signal_id`,
    )
    .all() as {
    signal_id: number;
    symbol: string;
    action: SignalAction;
    confidence: number;
    horizon_days: number;
    return_pct: number;
    benchmark_return_pct: number | null;
  }[];

  return rows.map((row) => ({
    signalId: row.signal_id,
    symbol: row.symbol,
    action: row.action,
    confidence: row.confidence,
    horizonDays: row.horizon_days,
    returnPct: row.return_pct,
    benchmarkReturnPct: row.benchmark_return_pct,
  }));
}

export function countSignals(): number {
  const row = getDb().prepare("SELECT COUNT(*) AS n FROM signals").get() as { n: number };
  return row.n;
}
