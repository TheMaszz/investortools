import { clamp } from "@/lib/scoring/score";
import type { LayerStatus, NewsItem } from "@/lib/domain/types";

export interface NewsSignalInput {
  sentiment: number;
  importance: number;
  publishedAt: string;
}

const HALF_LIFE_DAYS = 10;

/** คะแนนข่าว 0 ถึง 100 จาก sentiment ถ่วงน้ำหนักความสำคัญและความสด */
export function evaluateNews(items: NewsSignalInput[], now = new Date()): number {
  if (items.length === 0) return 50;

  let weighted = 0;
  let weightSum = 0;

  for (const item of items) {
    const ageDays = Math.max(
      0,
      (now.getTime() - new Date(item.publishedAt).getTime()) / 86_400_000,
    );
    const freshness = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    const weight = Math.max(1, item.importance) * freshness;
    weighted += clamp(item.sentiment, -1, 1) * weight;
    weightSum += weight;
  }

  if (weightSum === 0) return 50;
  return Math.round(clamp(50 + (weighted / weightSum) * 50));
}

export function averageSentiment(items: NewsSignalInput[]): number {
  if (items.length === 0) return 0;
  return items.reduce((sum, item) => sum + item.sentiment, 0) / items.length;
}

export const NEWS_WINDOW_DAYS = 30;

export interface NewsLayerResult {
  score: number | null;
  status: LayerStatus;
  missing: string[];
  /** ข่าวที่ผ่านการวิเคราะห์แล้วและใช้คำนวณจริง เรียงตามน้ำหนักมากไปน้อย */
  used: { item: NewsItem; weight: number }[];
}

/**
 * ชั้นข่าวของสัญญาณ: นับเฉพาะข่าวที่ AI วิเคราะห์แล้ว (model ไม่ว่าง)
 * ข่าวที่เก็บดิบไว้มี sentiment เริ่มต้น 0 ซึ่งไม่ใช่ผลวิเคราะห์ จึงไม่ถูกนำมาให้คะแนน
 */
export function evaluateNewsLayer(items: NewsItem[], now: Date): NewsLayerResult {
  const cutoff = now.getTime() - NEWS_WINDOW_DAYS * 86_400_000;
  const inWindow = items.filter((item) => new Date(item.publishedAt).getTime() >= cutoff);
  const analyzed = inWindow.filter((item) => item.model != null);
  const raw = inWindow.length - analyzed.length;

  const missing: string[] = [];
  if (raw > 0) missing.push(`ข่าว ${raw} รายการยังไม่ได้วิเคราะห์ จึงไม่นับ`);

  if (analyzed.length === 0) {
    return {
      score: null,
      status: "none",
      missing: inWindow.length === 0 ? [`ไม่มีข่าวใน ${NEWS_WINDOW_DAYS} วันที่ผ่านมา`] : missing,
      used: [],
    };
  }

  const score = evaluateNews(analyzed, now);
  const used = analyzed
    .map((item) => {
      const ageDays = Math.max(0, (now.getTime() - new Date(item.publishedAt).getTime()) / 86_400_000);
      return { item, weight: Math.max(1, item.importance) * Math.pow(0.5, ageDays / HALF_LIFE_DAYS) };
    })
    .sort((a, b) => b.weight * Math.abs(b.item.sentiment) - a.weight * Math.abs(a.item.sentiment));

  if (analyzed.length < 3) missing.push(`มีข่าวที่วิเคราะห์แล้วเพียง ${analyzed.length} รายการ`);

  return { score, status: analyzed.length >= 3 ? "ok" : "partial", missing, used };
}
