import type {
  AssetType,
  LayerKey,
  LayerScores,
  LayerStatus,
  PortfolioGuard,
  SignalAction,
} from "@/lib/domain/types";
import { isEtf } from "@/lib/domain/asset-type";
import {
  COVERAGE_CONFIDENCE_FLOOR,
  DEFAULT_SCORING_CONFIG,
  LAYER_WEIGHT_FACTOR,
  SCORING_WEIGHTS,
  type ScoringConfig,
} from "@/config/scoring";

export function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

const LAYER_KEYS: LayerKey[] = ["fundamentals", "valuation", "news", "technical"];

/** น้ำหนักพื้นฐานของแต่ละประเภทสินทรัพย์ (ก่อนตัดชั้นที่ไม่มีข้อมูล) */
export function layerWeightsFor(
  assetType: AssetType,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): LayerScores {
  return isEtf(assetType) ? config.etfWeights : config.weights;
}

/** เพดานสัดส่วนต่อตัวที่ใช้กับประเภทสินทรัพย์นั้น */
export function positionWeightCap(
  assetType: AssetType,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): number {
  return config.risk.caps[assetType];
}

export function normalizeWeights(weights: LayerScores): LayerScores {
  const total = weights.fundamentals + weights.valuation + weights.news + weights.technical;
  if (total <= 0) return SCORING_WEIGHTS;

  return {
    fundamentals: weights.fundamentals / total,
    valuation: weights.valuation / total,
    news: weights.news / total,
    technical: weights.technical / total,
  };
}

export function weightedScore(
  scores: LayerScores,
  weights: LayerScores = SCORING_WEIGHTS,
): number {
  const normalized = normalizeWeights(weights);
  const total =
    scores.fundamentals * normalized.fundamentals +
    scores.valuation * normalized.valuation +
    scores.news * normalized.news +
    scores.technical * normalized.technical;
  return Math.round(clamp(total) * 10) / 10;
}

/**
 * คะแนนที่หักตามสัดส่วนในพอร์ตเทียบเพดาน: ใต้เพดาน = 0, เกินเพดานเพิ่มเป็นเส้นตรงจนเต็ม maxPenalty
 * หักอย่างเดียว ไม่เคยเพิ่มคะแนน
 */
export function positionWeightPenalty(
  weight: number,
  cap: number,
  guard: ScoringConfig["risk"]["guard"] = DEFAULT_SCORING_CONFIG.risk.guard,
): number {
  if (cap <= 0 || weight <= cap) return 0;
  const progress =
    clamp(((weight / cap - 1) / (guard.fullAtCapMultiple - 1)) * 100, 0, 100) / 100;
  return Math.round(guard.maxPenalty * progress * 10) / 10;
}

export function buildPortfolioGuard(
  assetType: AssetType,
  weight: number | null,
  config: ScoringConfig = DEFAULT_SCORING_CONFIG,
): PortfolioGuard {
  const cap = positionWeightCap(assetType, config);
  return {
    weight,
    cap,
    penalty: weight == null ? 0 : positionWeightPenalty(weight, cap, config.risk.guard),
  };
}

export interface LayerInput {
  /** null = ไม่มีข้อมูลพอจะให้คะแนน */
  score: number | null;
  status: LayerStatus;
}

export interface CombinedScore {
  total: number;
  /** ผลรวมน้ำหนักที่มีข้อมูลจริง 0 ถึง 1 (1 = ครบทุกชั้นที่ใช้กับสินทรัพย์นี้) */
  coverage: number;
  /** น้ำหนักที่ใช้จริงต่อชั้น (รวมกัน = coverage ก่อน normalize) */
  effectiveWeights: LayerScores;
  /** คะแนนต่อชั้นที่ใช้จริง: ชั้นที่ไม่มีข้อมูลหรือถูกข้ามเป็น null (ไม่ใช่ 50 และไม่ใช่คะแนนรวม) */
  scored: Record<LayerKey, number | null>;
  /** คะแนนต่อชั้นสำหรับแสดง/บันทึก: ชั้นที่ไม่ได้ใช้ถูกแทนด้วยคะแนนรวม */
  scores: LayerScores;
}

/**
 * รวมคะแนนโดยลดน้ำหนักชั้นที่ข้อมูลไม่ครบ (partial) และตัดชั้นที่ไม่มีข้อมูล (none) หรือถูกข้าม (skipped) ออก
 * แล้ว normalize ใหม่ ไม่เติม 50 แทนข้อมูลที่ขาดอย่างเงียบ ๆ
 * คืน null เมื่อไม่มีชั้นไหนมีข้อมูลเลย
 */
export function combineLayers(
  layers: Record<LayerKey, LayerInput>,
  weights: LayerScores = SCORING_WEIGHTS,
): CombinedScore | null {
  const normalized = normalizeWeights(weights);
  const effective = { fundamentals: 0, valuation: 0, news: 0, technical: 0 } as LayerScores;

  for (const key of LAYER_KEYS) {
    const layer = layers[key];
    effective[key] = layer.score == null ? 0 : normalized[key] * LAYER_WEIGHT_FACTOR[layer.status];
  }

  const coverage = LAYER_KEYS.reduce((sum, key) => sum + effective[key], 0);
  if (coverage <= 0) return null;

  const weighted = LAYER_KEYS.reduce((sum, key) => sum + (layers[key].score ?? 0) * effective[key], 0);
  const total = Math.round(clamp(weighted / coverage) * 10) / 10;

  const scored = {} as Record<LayerKey, number | null>;
  for (const key of LAYER_KEYS) {
    const score = layers[key].score;
    scored[key] = score != null && effective[key] > 0 ? score : null;
  }

  const scores: LayerScores = {
    fundamentals: scored.fundamentals ?? total,
    valuation: scored.valuation ?? total,
    news: scored.news ?? total,
    technical: scored.technical ?? total,
  };

  return {
    total,
    coverage: Math.round(coverage * 1000) / 1000,
    effectiveWeights: effective,
    scored,
    scores,
  };
}

/** ความมั่นใจลดลงตามความครบของข้อมูล (ครบ 100% = ไม่ลด) */
export function adjustConfidenceForCoverage(confidence: number, coverage: number): number {
  const factor = COVERAGE_CONFIDENCE_FLOOR + (1 - COVERAGE_CONFIDENCE_FLOOR) * clamp(coverage, 0, 1);
  return Math.round(clamp(confidence * factor));
}

export interface Decision {
  action: SignalAction;
  confidence: number;
  reason: string | null;
}

/**
 * กฎโปร่งใส: คะแนนรวมกำหนดสัญญาณหลัก แต่มีเพดานล่างบางข้อที่ override ได้
 * เพื่อไม่ให้หุ้นที่พื้นฐานพังถูกตัดสินเป็น "ถือ" เพราะข่าวดีระยะสั้น
 *
 * กฎ override ใช้คะแนนพื้นฐานที่มีอยู่จริงเท่านั้น: null/undefined (ไม่มีข้อมูลหรือถูกข้ามอย่าง ETF)
 * ไม่กระตุ้นกฎ ให้ตัดสินจากคะแนนรวมอย่างเดียว
 */
export function decideAction(
  total: number,
  scores: Partial<Record<LayerKey, number | null>>,
  thresholds: ScoringConfig["thresholds"] = DEFAULT_SCORING_CONFIG.thresholds,
): Decision {
  const fundamentals = scores.fundamentals;
  const hasFundamentals = typeof fundamentals === "number";

  if (hasFundamentals && fundamentals < 30) {
    return {
      action: "sell",
      confidence: 88,
      reason: "คะแนนพื้นฐานต่ำกว่า 30 (รายได้หรือกำไรหดตัวต่อเนื่อง)",
    };
  }

  if (hasFundamentals && fundamentals < 40 && total >= thresholds.hold) {
    return {
      action: "trim",
      confidence: 72,
      reason: "พื้นฐานอ่อนแม้คะแนนรวมยังดี ลดความเสี่ยงก่อน",
    };
  }

  if (total >= thresholds.buy) {
    return {
      action: "buy",
      confidence: confidenceFor(total),
      reason: null,
    };
  }

  if (total >= thresholds.hold) {
    return {
      action: "hold",
      confidence: confidenceFor(total),
      reason: null,
    };
  }

  if (total >= thresholds.trim) {
    return {
      action: "trim",
      confidence: confidenceFor(total),
      reason: null,
    };
  }

  return {
    action: "sell",
    confidence: confidenceFor(total),
    reason: null,
  };
}

/** ยิ่งคะแนนห่างจากกลาง 50 มาก ความมั่นใจยิ่งสูง แต่ไม่เกิน 95 */
function confidenceFor(total: number) {
  return Math.round(clamp(50 + Math.abs(total - 50), 55, 95));
}

export function actionLabel(action: SignalAction): string {
  switch (action) {
    case "buy":
      return "ซื้อ";
    case "hold":
      return "ถือ";
    case "trim":
      return "ลดสัดส่วน";
    case "sell":
      return "ขาย";
  }
}
