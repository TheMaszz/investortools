import { CONFIDENCE_BANDS, MIN_SAMPLE_SIZE } from "@/config/scoring";
import type { SignalAction } from "@/lib/domain/types";
import { isHit } from "./outcome";

export type ConfidenceBandId = (typeof CONFIDENCE_BANDS)[number]["id"];

export function confidenceBand(confidence: number): (typeof CONFIDENCE_BANDS)[number] {
  return CONFIDENCE_BANDS.find((band) => confidence >= band.min) ?? CONFIDENCE_BANDS[CONFIDENCE_BANDS.length - 1];
}

/**
 * "ชนะตลาด": buy/hold ถูกเมื่อหุ้นให้ผลตอบแทนมากกว่า SPY ช่วงเดียวกัน
 * trim/sell ถูกเมื่อหุ้นให้ผลตอบแทนน้อยกว่า SPY (เท่ากันนับว่าพลาด)
 */
export function isBeatMarket(action: SignalAction, returnPct: number, benchmarkReturnPct: number): boolean {
  const excess = returnPct - benchmarkReturnPct;
  return action === "trim" || action === "sell" ? excess < 0 : excess > 0;
}

/** ผลตอบแทนส่วนเกินเทียบตลาดในทิศของสัญญาณ (sell ที่หุ้นแพ้ตลาด 5% = +5) */
export function directionalExcess(action: SignalAction, returnPct: number, benchmarkReturnPct: number): number {
  const excess = returnPct - benchmarkReturnPct;
  return action === "trim" || action === "sell" ? -excess : excess;
}

export interface TrackRow {
  action: SignalAction;
  confidence: number;
  horizonDays: number;
  returnPct: number;
  benchmarkReturnPct: number | null;
}

export interface TrackStats {
  /** ผลที่ครบกำหนดทั้งหมด (นับแม้ยังไม่มีข้อมูล SPY) */
  total: number;
  /** ผลที่มีข้อมูลเทียบ SPY ใช้คำนวณอัตราชนะตลาด */
  n: number;
  wins: number;
  winRate: number | null;
  averageExcessPct: number | null;
  /** ถูกทางตามทิศราคาอย่างเดียว (ไม่เทียบตลาด) */
  directionHits: number;
  directionRate: number | null;
  /** n < MIN_SAMPLE_SIZE: ยังสรุปไม่ได้ว่ากฎแม่น */
  lowSample: boolean;
}

export function computeStats(rows: TrackRow[]): TrackStats {
  const withBenchmark = rows.filter((row) => row.benchmarkReturnPct != null);
  const wins = withBenchmark.filter((row) =>
    isBeatMarket(row.action, row.returnPct, row.benchmarkReturnPct as number),
  ).length;
  const directionHits = rows.filter((row) => isHit(row.action, row.returnPct)).length;
  const excessValues = withBenchmark.map((row) =>
    directionalExcess(row.action, row.returnPct, row.benchmarkReturnPct as number),
  );

  return {
    total: rows.length,
    n: withBenchmark.length,
    wins,
    winRate: withBenchmark.length > 0 ? wins / withBenchmark.length : null,
    averageExcessPct:
      excessValues.length > 0 ? excessValues.reduce((sum, value) => sum + value, 0) / excessValues.length : null,
    directionHits,
    directionRate: rows.length > 0 ? directionHits / rows.length : null,
    lowSample: withBenchmark.length < MIN_SAMPLE_SIZE,
  };
}

export interface TrackRecordSummary {
  horizons: number[];
  overall: Record<number, TrackStats>;
  byBand: { id: ConfidenceBandId; label: string; stats: Record<number, TrackStats> }[];
  byAction: { action: SignalAction; stats: Record<number, TrackStats> }[];
}

const ACTIONS: SignalAction[] = ["buy", "hold", "trim", "sell"];

/** สถิติสมุดสัญญาณ: รวม แยกตามระดับความมั่นใจ และแยกตามสัญญาณ ต่อจุดตรวจ (ไม่ปรับน้ำหนักอะไรอัตโนมัติ) */
export function summarizeTrackRecord(rows: TrackRow[], horizons: readonly number[]): TrackRecordSummary {
  const forHorizon = (horizon: number, filter: (row: TrackRow) => boolean = () => true) =>
    computeStats(rows.filter((row) => row.horizonDays === horizon && filter(row)));

  const perHorizon = (filter: (row: TrackRow) => boolean) =>
    Object.fromEntries(horizons.map((horizon) => [horizon, forHorizon(horizon, filter)])) as Record<number, TrackStats>;

  return {
    horizons: [...horizons],
    overall: perHorizon(() => true),
    byBand: CONFIDENCE_BANDS.map((band) => ({
      id: band.id,
      label: band.label,
      stats: perHorizon((row) => confidenceBand(row.confidence).id === band.id),
    })),
    byAction: ACTIONS.map((action) => ({ action, stats: perHorizon((row) => row.action === action) })),
  };
}
