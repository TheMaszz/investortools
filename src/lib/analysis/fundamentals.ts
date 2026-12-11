import { clamp } from "@/lib/scoring/score";
import type { Finding, FindingTone } from "./findings";

export interface FundamentalsInput {
  revenueGrowthPct: number | null;
  epsGrowthPct: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  debtToEquity: number | null;
  freeCashFlowMarginPct: number | null;
  earningsSurprisePct: number | null;
}

export interface FundamentalsEvaluation {
  score: number;
  notes: string[];
  findings: Finding[];
  /** ตัวเลขหลักที่ไม่มีข้อมูล (earningsSurprise ไม่นับ เพราะยังไม่มีแหล่งข้อมูล) */
  missing: string[];
}

/** ตัวเลขหลักที่ใช้ตัดสินชั้นพื้นฐาน เรียงตามชื่อที่แสดงเมื่อขาด */
export const CORE_FUNDAMENTAL_FIELDS: { key: keyof FundamentalsInput; label: string }[] = [
  { key: "revenueGrowthPct", label: "การเติบโตของรายได้" },
  { key: "epsGrowthPct", label: "การเติบโตของ EPS" },
  { key: "grossMarginPct", label: "อัตรากำไรขั้นต้น" },
  { key: "operatingMarginPct", label: "อัตรากำไรจากการดำเนินงาน" },
  { key: "debtToEquity", label: "หนี้ต่อทุน" },
  { key: "freeCashFlowMarginPct", label: "กระแสเงินสดอิสระ" },
];

function scoreGrowth(value: number | null, good: number, bad: number) {
  if (value == null) return 0;
  if (value >= good) return 12;
  if (value >= good / 2) return 6;
  if (value <= bad) return -12;
  return 0;
}

/** คะแนนคุณภาพงบ 0 ถึง 100 จากตัวเลขที่คำนวณได้ ไม่เรียก AI */
export function evaluateFundamentals(input: FundamentalsInput): FundamentalsEvaluation {
  let score = 50;
  const findings: Finding[] = [];
  const add = (key: string, tone: FindingTone, text: string) => findings.push({ key, tone, text });

  const revenueScore = scoreGrowth(input.revenueGrowthPct, 15, -5);
  const epsScore = scoreGrowth(input.epsGrowthPct, 20, -10);
  score += revenueScore + epsScore;

  if (input.revenueGrowthPct != null) {
    add(
      "revenueGrowth",
      revenueScore > 0 ? "positive" : revenueScore < 0 ? "negative" : "neutral",
      input.revenueGrowthPct >= 0
        ? `รายได้โต ${input.revenueGrowthPct.toFixed(1)}%`
        : `รายได้หด ${Math.abs(input.revenueGrowthPct).toFixed(1)}%`,
    );
  }

  if (input.epsGrowthPct != null) {
    add(
      "epsGrowth",
      epsScore > 0 ? "positive" : epsScore < 0 ? "negative" : "neutral",
      input.epsGrowthPct >= 0
        ? `กำไรต่อหุ้นโต ${input.epsGrowthPct.toFixed(1)}%`
        : `กำไรต่อหุ้นหด ${Math.abs(input.epsGrowthPct).toFixed(1)}%`,
    );
  }

  if (input.grossMarginPct != null) {
    if (input.grossMarginPct >= 50) {
      score += 8;
      add("grossMargin", "positive", `อัตรากำไรขั้นต้น ${input.grossMarginPct.toFixed(1)}%`);
    } else if (input.grossMarginPct < 30) {
      score -= 8;
      add("grossMargin", "negative", `อัตรากำไรขั้นต้นต่ำ ${input.grossMarginPct.toFixed(1)}%`);
    }
  }

  if (input.operatingMarginPct != null) {
    if (input.operatingMarginPct >= 20) {
      score += 8;
      add("operatingMargin", "positive", `อัตรากำไรจากการดำเนินงาน ${input.operatingMarginPct.toFixed(1)}%`);
    } else if (input.operatingMarginPct < 5) {
      score -= 8;
      add("operatingMargin", "negative", `อัตรากำไรจากการดำเนินงานต่ำ ${input.operatingMarginPct.toFixed(1)}%`);
    }
  }

  if (input.debtToEquity != null) {
    if (input.debtToEquity <= 0.5) {
      score += 6;
      add("debtToEquity", "positive", `หนี้ต่อทุน ${input.debtToEquity.toFixed(2)} เท่า (ต่ำ)`);
    } else if (input.debtToEquity > 2) {
      score -= 10;
      add("debtToEquity", "negative", `หนี้ต่อทุน ${input.debtToEquity.toFixed(2)} เท่า (สูง)`);
    }
  }

  if (input.freeCashFlowMarginPct != null) {
    if (input.freeCashFlowMarginPct >= 15) {
      score += 8;
      add("freeCashFlow", "positive", `กระแสเงินสดอิสระ ${input.freeCashFlowMarginPct.toFixed(1)}% ของรายได้`);
    } else if (input.freeCashFlowMarginPct < 0) {
      score -= 12;
      add("freeCashFlow", "negative", `กระแสเงินสดอิสระติดลบ ${input.freeCashFlowMarginPct.toFixed(1)}% ของรายได้`);
    }
  }

  if (input.earningsSurprisePct != null) {
    let tone: FindingTone = "neutral";
    if (input.earningsSurprisePct > 5) {
      score += 5;
      tone = "positive";
    } else if (input.earningsSurprisePct < -5) {
      score -= 8;
      tone = "negative";
    }
    add(
      "earningsSurprise",
      tone,
      input.earningsSurprisePct >= 0
        ? `กำไรเหนือคาด ${input.earningsSurprisePct.toFixed(1)}%`
        : `กำไรต่ำกว่าคาด ${Math.abs(input.earningsSurprisePct).toFixed(1)}%`,
    );
  }

  const missing = CORE_FUNDAMENTAL_FIELDS.filter((field) => input[field.key] == null).map(
    (field) => field.label,
  );

  return {
    score: Math.round(clamp(score)),
    notes: findings.map((finding) => finding.text),
    findings,
    missing,
  };
}
