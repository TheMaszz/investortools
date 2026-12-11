import { clamp } from "@/lib/scoring/score";
import type { Finding, FindingTone } from "./findings";

export interface ValuationInput {
  pe: number | null;
  peg: number | null;
  evSales: number | null;
  /** เปอร์เซ็นไทล์ของ P/E เทียบประวัติตัวเอง 0 ถึง 1 (1 = แพงสุด) */
  peHistoryPercentile: number | null;
}

export interface ValuationEvaluation {
  score: number;
  notes: string[];
  findings: Finding[];
}

/** คะแนนมูลค่า 0 ถึง 100 สูง = ราคาไม่ตึงเมื่อเทียบพื้นฐาน */
export function evaluateValuation(input: ValuationInput): ValuationEvaluation {
  let score = 50;
  const findings: Finding[] = [];
  const add = (key: string, tone: FindingTone, text: string) => findings.push({ key, tone, text });

  if (input.peg != null && input.peg > 0) {
    if (input.peg <= 1) {
      score += 15;
      add("peg", "positive", `PEG ${input.peg.toFixed(2)} ต่ำกว่า 1`);
    } else if (input.peg <= 1.8) {
      score += 6;
    } else if (input.peg > 3) {
      score -= 15;
      add("peg", "negative", `PEG ${input.peg.toFixed(2)} สูงเกิน 3`);
    }
  }

  if (input.pe != null && input.pe > 0) {
    let tone: FindingTone = "neutral";
    if (input.pe <= 15) {
      score += 10;
      tone = "positive";
    } else if (input.pe >= 45) {
      score -= 12;
      tone = "negative";
    }
    add("pe", tone, `P/E ${input.pe.toFixed(1)} เท่า`);
  }

  if (input.evSales != null) {
    if (input.evSales <= 2) score += 8;
    else if (input.evSales >= 12) score -= 12;
  }

  if (input.peHistoryPercentile != null) {
    if (input.peHistoryPercentile <= 0.25) {
      score += 10;
      add("peHistory", "positive", "P/E อยู่ช่วงถูกของประวัติตัวเอง");
    } else if (input.peHistoryPercentile >= 0.8) {
      score -= 12;
      add("peHistory", "negative", "P/E อยู่ช่วงแพงของประวัติตัวเอง");
    }
  }

  return {
    score: Math.round(clamp(score)),
    notes: findings.map((finding) => finding.text),
    findings,
  };
}
