import type { LayerScores, SignalAction } from "@/lib/domain/types";
import { PRICE_RULES, type PriceRules } from "@/config/scoring";
import { decideAction, weightedScore, type Decision } from "@/lib/scoring/score";

export interface SignalDraftInput {
  symbol: string;
  price: number | null;
  atr14: number | null;
  scores: LayerScores;
  /** คะแนนมูลค่าต่ำมาก แปลว่าราคาตึง ควรลดเป้าหมายฝั่งซื้อ */
  valuationStretched?: boolean;
  /** ใส่เมื่อคะแนนรวมและการตัดสินคำนวณไว้แล้ว (เช่นรวมแบบลดน้ำหนักชั้นที่ข้อมูลไม่ครบ) */
  total?: number;
  decision?: Decision;
  /** กฎ ATR ที่ผู้ใช้ตั้งไว้ในหน้า /settings */
  priceRules?: PriceRules;
}

export interface SignalDraft {
  symbol: string;
  total: number;
  action: SignalAction;
  confidence: number;
  overrideReason: string | null;
  buyZoneLow: number | null;
  buyZoneHigh: number | null;
  target: number | null;
  stop: number | null;
}

function roundPrice(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * สร้างร่างสัญญาณจากตัวเลขล้วน ๆ เพื่อให้ตรวจย้อนหลังได้
 * โซนซื้อ เป้าหมาย และจุดยอมแพ้ อ้างอิง ATR ไม่ใช่การพยากรณ์ราคา
 */
export function buildSignalDraft(input: SignalDraftInput): SignalDraft {
  const total = input.total ?? weightedScore(input.scores);
  const decision = input.decision ?? decideAction(total, input.scores);
  const rules = input.priceRules ?? PRICE_RULES;

  let buyZoneLow: number | null = null;
  let buyZoneHigh: number | null = null;
  let target: number | null = null;
  let stop: number | null = null;

  if (input.price != null && input.atr14 != null && input.atr14 > 0) {
    const price = input.price;
    const atr = input.atr14;

    if (decision.action === "buy" || decision.action === "hold") {
      buyZoneLow = roundPrice(price - atr * rules.buyZoneLowerAtr);
      buyZoneHigh = roundPrice(price - atr * rules.buyZoneUpperAtr);
    }

    const targetMultiple = input.valuationStretched
      ? rules.atrTargetMultiple / 2
      : rules.atrTargetMultiple;

    target = roundPrice(price + atr * targetMultiple);
    stop = roundPrice(price - atr * rules.atrStopMultiple);
  }

  return {
    symbol: input.symbol.toUpperCase(),
    total,
    action: decision.action,
    confidence: decision.confidence,
    overrideReason: decision.reason,
    buyZoneLow,
    buyZoneHigh,
    target,
    stop,
  };
}
