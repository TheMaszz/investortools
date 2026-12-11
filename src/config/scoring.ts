import type { AssetType, LayerScores, LayerStatus } from "@/lib/domain/types";

/**
 * น้ำหนักของแต่ละชั้นการวิเคราะห์ ต้องรวมกันได้ 1
 * ค่าเริ่มต้นอยู่ที่นี่ ค่าที่บันทึกในหน้า /settings จะทับค่าชุดนี้ตอนใช้งาน
 */
export const SCORING_WEIGHTS: LayerScores = {
  fundamentals: 0.3,
  valuation: 0.25,
  news: 0.25,
  technical: 0.2,
};

/**
 * น้ำหนักของ ETF: ไม่มีงบและ P/E ของบริษัท จึงข้ามชั้นพื้นฐานกับมูลค่า (น้ำหนัก 0)
 * แล้วใช้ข่าวกับเทคนิค น้ำหนักที่เหลือถูก normalize ให้รวมเป็น 1
 * สัดส่วนในพอร์ตไม่ใช่ชั้นคะแนน แต่เป็นตัวกันความเสี่ยง (ดู POSITION_WEIGHT_CAPS)
 */
export const ETF_LAYER_WEIGHTS: LayerScores = {
  fundamentals: 0,
  valuation: 0,
  news: 0.25,
  technical: 0.2,
};

/** เกณฑ์ตัดสินสัญญาณจากคะแนนรวม 0 ถึง 100 */
export const ACTION_THRESHOLDS = {
  buy: 70,
  hold: 50,
  trim: 35,
} as const;

/**
 * ตัวคูณน้ำหนักตามความครบของข้อมูลในแต่ละชั้น
 * ok = ใช้เต็ม, partial = ลดครึ่ง, none/skipped = ไม่นับ (น้ำหนักที่เหลือถูก normalize ใหม่)
 */
export const LAYER_WEIGHT_FACTOR: Record<LayerStatus, number> = {
  ok: 1,
  partial: 0.5,
  none: 0,
  skipped: 0,
};

/** ถ้าน้ำหนักที่มีข้อมูลรวมกันต่ำกว่านี้ จะไม่ออกสัญญาณ (ข้อมูลน้อยเกินไปที่จะตัดสิน) */
export const MIN_SIGNAL_COVERAGE = 0.4;

/** ความมั่นใจถูกลดตามความครบของข้อมูล: ×(floor + (1 - floor) × coverage) */
export const COVERAGE_CONFIDENCE_FLOOR = 0.6;

/** แบ่งระดับความมั่นใจสำหรับสมุดสัญญาณ */
export const CONFIDENCE_BANDS = [
  { id: "high", label: "สูง", min: 80 },
  { id: "medium", label: "กลาง", min: 65 },
  { id: "low", label: "ต่ำ", min: 0 },
] as const;

/** ตัวอย่างน้อยกว่านี้ยังสรุปไม่ได้ว่ากฎแม่น */
export const MIN_SAMPLE_SIZE = 20;

/** จุดตรวจผลสัญญาณ (วันปฏิทินหลังวันที่ของข้อมูล) */
export const OUTCOME_HORIZONS = [30, 90] as const;

/** ตัวเทียบตลาดสำหรับสมุดสัญญาณ */
export const BENCHMARK_SYMBOL = "SPY";

/** เพดานความเสี่ยงพอร์ต ใช้ในหน้าความเสี่ยงและกฎลดสัดส่วน */
export const RISK_LIMITS = {
  maxPositionWeight: 0.15,
  maxSectorWeight: 0.4,
} as const;

/**
 * เพดานสัดส่วนต่อตัวตามประเภทสินทรัพย์ ใช้ทั้งหน้าความเสี่ยงและตัวกันความเสี่ยงของสัญญาณ
 * ETF ตลาดกว้างเป็นหลักของพอร์ตได้จึงสูง ส่วน ETF เฉพาะกลุ่มกระจายไม่จริงจึงใกล้หุ้นเดี่ยว
 */
export const POSITION_WEIGHT_CAPS: Record<AssetType, number> = {
  stock: RISK_LIMITS.maxPositionWeight,
  etf: 0.75,
  etf_sector: 0.25,
};

/**
 * ตัวกันความเสี่ยงสัดส่วนพอร์ตของ ETF: ใต้เพดานไม่หักคะแนน เกินเพดานหักจากคะแนนรวมเป็นเส้นตรง
 * จนหักเต็ม maxPenalty เมื่อถึง fullAtCapMultiple เท่าของเพดาน (หักอย่างเดียว ไม่เคยเพิ่มคะแนน)
 */
export const PORTFOLIO_GUARD = {
  maxPenalty: 20,
  fullAtCapMultiple: 1.5,
} as const;

/** กฎราคาอ้างอิง ATR ไม่ใช่การพยากรณ์ */
export const PRICE_RULES = {
  atrStopMultiple: 2,
  atrTargetMultiple: 4,
  buyZoneLowerAtr: 0.75,
  buyZoneUpperAtr: 0.15,
} as const;

export interface PriceRules {
  atrStopMultiple: number;
  atrTargetMultiple: number;
  buyZoneLowerAtr: number;
  buyZoneUpperAtr: number;
}

/**
 * ค่าตั้งต้นทั้งหมดที่หน้า /settings แก้ได้ (ด้านความเสี่ยงและน้ำหนัก)
 * ฟังก์ชันใน lib/scoring รับ object นี้ได้ เพื่อให้ค่าที่ผู้ใช้บันทึกมีผลทันที
 */
export interface ScoringConfig {
  weights: LayerScores;
  etfWeights: LayerScores;
  thresholds: { buy: number; hold: number; trim: number };
  minSignalCoverage: number;
  risk: {
    maxPositionWeight: number;
    maxSectorWeight: number;
    caps: Record<AssetType, number>;
    guard: { maxPenalty: number; fullAtCapMultiple: number };
  };
  priceRules: PriceRules;
}

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  weights: SCORING_WEIGHTS,
  etfWeights: ETF_LAYER_WEIGHTS,
  thresholds: ACTION_THRESHOLDS,
  minSignalCoverage: MIN_SIGNAL_COVERAGE,
  risk: {
    maxPositionWeight: RISK_LIMITS.maxPositionWeight,
    maxSectorWeight: RISK_LIMITS.maxSectorWeight,
    caps: POSITION_WEIGHT_CAPS,
    guard: PORTFOLIO_GUARD,
  },
  priceRules: PRICE_RULES,
};
