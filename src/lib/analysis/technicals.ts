import { clamp } from "@/lib/scoring/score";
import type { PriceBar } from "@/lib/domain/types";
import type { Finding, FindingTone } from "./findings";

export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((sum, value) => sum + value, 0) / period;
}

/** SMA ทุกตำแหน่ง (null จนกว่าจะมีข้อมูลครบ period) ใช้วาดเส้นบนกราฟ */
export function smaSeries(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = [];
  let sum = 0;
  for (let index = 0; index < values.length; index += 1) {
    sum += values[index];
    if (index >= period) sum -= values[index - period];
    result.push(index >= period - 1 ? sum / period : null);
  }
  return result;
}

/** RSI แบบ Wilder ใช้ค่าเฉลี่ยกำไรขาดทุนแบบ exponential */
export function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;

  let gain = 0;
  let loss = 0;
  for (let index = 1; index <= period; index += 1) {
    const change = values[index] - values[index - 1];
    if (change >= 0) gain += change;
    else loss -= change;
  }

  let averageGain = gain / period;
  let averageLoss = loss / period;

  for (let index = period + 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
  }

  if (averageLoss === 0) return 100;
  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}

export function atr(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14,
): number | null {
  if (closes.length <= period) return null;

  const trueRanges: number[] = [];
  for (let index = 1; index < closes.length; index += 1) {
    const highLow = highs[index] - lows[index];
    const highPrevClose = Math.abs(highs[index] - closes[index - 1]);
    const lowPrevClose = Math.abs(lows[index] - closes[index - 1]);
    trueRanges.push(Math.max(highLow, highPrevClose, lowPrevClose));
  }

  const slice = trueRanges.slice(-period);
  return slice.reduce((sum, value) => sum + value, 0) / slice.length;
}

export function supportResistance(
  closes: number[],
  lookback = 60,
): { support: number | null; resistance: number | null } {
  const slice = closes.slice(-lookback);
  if (slice.length === 0) return { support: null, resistance: null };
  return {
    support: Math.min(...slice),
    resistance: Math.max(...slice),
  };
}

export interface TechnicalInput {
  closes: number[];
  highs?: number[];
  lows?: number[];
}

/**
 * แปลงแท่งราคาเป็น input ของตัวชี้วัด โดยใช้ชุด adjusted เท่านั้น
 * (ราคาดิบกระโดดตอน split/ปันผล ทำให้ SMA/RSI/ATR เพี้ยน) ราคาดิบมีไว้แสดงผลเท่านั้น
 */
export function technicalInputFromBars(bars: PriceBar[]): TechnicalInput {
  return {
    closes: bars.map((bar) => bar.adjClose),
    highs: bars.map((bar) => bar.adjHigh),
    lows: bars.map((bar) => bar.adjLow),
  };
}

export function evaluateTechnicalsFromBars(bars: PriceBar[]): TechnicalEvaluation {
  return evaluateTechnicals(technicalInputFromBars(bars));
}

export interface TechnicalEvaluation {
  score: number;
  price: number | null;
  sma50: number | null;
  sma200: number | null;
  rsi14: number | null;
  atr14: number | null;
  support: number | null;
  resistance: number | null;
  notes: string[];
  findings: Finding[];
  /** ตัวชี้วัดที่คำนวณไม่ได้เพราะแท่งราคาไม่พอ */
  missing: string[];
}

/**
 * คะแนนเทคนิค 0 ถึง 100 จากแนวโน้มและโมเมนตัม ไม่ได้พยากรณ์ราคา
 * ใช้ประกอบการเลือกจังหวะ ไม่ใช่เหตุผลหลักในการถือ
 */
export function evaluateTechnicals(input: TechnicalInput): TechnicalEvaluation {
  const { closes } = input;
  const price = closes.at(-1) ?? null;
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);
  const rsi14 = rsi(closes, 14);
  const atr14 =
    input.highs && input.lows ? atr(input.highs, input.lows, closes, 14) : null;
  const { support, resistance } = supportResistance(closes);

  let score = 50;
  const findings: Finding[] = [];
  const add = (key: string, tone: FindingTone, text: string) => findings.push({ key, tone, text });

  if (price != null && sma50 != null) {
    if (price > sma50) {
      score += 10;
      add("price_vs_sma50", "positive", "ราคายืนเหนือ MA50");
    } else {
      score -= 10;
      add("price_vs_sma50", "negative", "ราคาต่ำกว่า MA50");
    }
  }

  if (price != null && sma200 != null) {
    if (price > sma200) {
      score += 15;
      add("price_vs_sma200", "positive", "ราคายืนเหนือ MA200");
    } else {
      score -= 15;
      add("price_vs_sma200", "negative", "ราคาต่ำกว่า MA200");
    }
  }

  if (sma50 != null && sma200 != null) {
    if (sma50 > sma200) {
      score += 15;
      add("sma_cross", "positive", "MA50 อยู่เหนือ MA200");
    } else {
      score -= 10;
      add("sma_cross", "negative", "MA50 อยู่ใต้ MA200");
    }
  }

  if (rsi14 != null) {
    if (rsi14 >= 45 && rsi14 <= 65) {
      score += 10;
      add("rsi", "positive", `RSI ${rsi14.toFixed(1)} อยู่ในโซนสมดุล`);
    } else if (rsi14 > 75) {
      score -= 10;
      add("rsi", "negative", `RSI ${rsi14.toFixed(1)} สูงเกินไป`);
    } else if (rsi14 < 30) {
      score += 5;
      add("rsi", "neutral", `RSI ${rsi14.toFixed(1)} ต่ำมาก อาจมีแรงซื้อกลับ`);
    }
  }

  const missing: string[] = [];
  if (sma50 == null) missing.push("MA50");
  if (sma200 == null) missing.push("MA200");
  if (rsi14 == null) missing.push("RSI14");
  if (atr14 == null) missing.push("ATR14");

  return {
    score: Math.round(clamp(score)),
    price,
    sma50,
    sma200,
    rsi14,
    atr14,
    support,
    resistance,
    notes: findings.map((finding) => finding.text),
    findings,
    missing,
  };
}
