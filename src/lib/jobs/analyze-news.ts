import { createHash } from "node:crypto";
import { z } from "zod";
import { classifyNews } from "@/lib/ai";
import { NEWS_PROMPT_VERSION } from "@/lib/ai/prompts";
import { newsSourceId, validateSourcedReasons } from "@/lib/ai/sources";
import type { NewsClassification, NewsInput } from "@/lib/ai/types";
import { NEWS_WINDOW_DAYS } from "@/lib/analysis/news";
import { findCachedAnalysis, recordAnalysis } from "@/lib/db/repositories/analyses";
import { listUnanalyzedNews, updateNewsAnalysis } from "@/lib/db/repositories/news";
import type { NewsItem, NewsReason } from "@/lib/domain/types";
import { addDays, toIsoDate } from "@/lib/iso-date";
import { getAiSettings } from "@/lib/settings/app-config";

/** จำนวนข่าวต่อหุ้นที่จะส่งให้ AI วิเคราะห์ต่อรอบ (ส่วนที่เหลือเก็บเป็นข่าวดิบรอรอบหน้า) */
export function newsPerSymbol() {
  return getAiSettings().newsPerSymbol;
}

/** เพดานการเรียก AI ต่อรอบ เพื่อไม่ให้ชนโควตารายวันของ free tier */
export function aiCallLimit() {
  return getAiSettings().maxCallsPerRun;
}

export function isQuotaError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /429|RESOURCE_EXHAUSTED|quota/i.test(message);
}

/** แคชคีย์จากเนื้อหาข่าวที่ส่งให้ AI จริง + เวอร์ชัน prompt (ไม่รวม id ของแถว) */
export function newsInputHash(item: Pick<NewsItem, "symbol" | "headline" | "summary" | "source" | "publishedAt">) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        v: NEWS_PROMPT_VERSION,
        symbol: item.symbol.toUpperCase(),
        headline: item.headline,
        summary: item.summary ?? null,
        source: item.source,
        publishedAt: item.publishedAt,
      }),
    )
    .digest("hex");
}

const cachedOutputSchema = z.object({
  sentiment: z.number(),
  importance: z.number(),
  summary: z.string(),
  tags: z.array(z.string()),
  reasons: z.array(z.object({ kind: z.enum(["entry", "risk"]), text: z.string() })),
});

type CachedOutput = z.infer<typeof cachedOutputSchema>;

export interface AnalyzeOptions {
  classify?: (input: NewsInput) => Promise<{ value: NewsClassification; model: string; providerId: string }>;
  maxCalls?: number;
  perSymbol?: number;
  now?: Date;
}

export interface AnalyzeReport {
  /** ข่าวที่ยังไม่เคยวิเคราะห์ในช่วง 30 วัน */
  pending: number;
  /** ใช้ผลที่เคยวิเคราะห์ไว้ (ไม่เรียก AI) */
  cacheHits: number;
  aiCalls: number;
  analyzed: number;
  failed: number;
  /** เหตุผลที่ AI ให้แต่ถูกทิ้งเพราะที่มาไม่ถูกต้อง */
  droppedReasons: number;
  quotaStopped: boolean;
}

/**
 * วิเคราะห์ข่าวที่ยังเป็นข่าวดิบ (model ว่าง): ใช้แคชตาม input hash ก่อน ไม่พอค่อยเรียก AI ภายในเพดาน
 * - ข่าวที่เคยวิเคราะห์แล้วไม่ถูกเลือกอีก และเนื้อหาเดิมไม่ถูกส่งซ้ำ แม้แถวข่าวจะถูกสร้างใหม่
 * - ส่งให้ AI เฉพาะ ticker กับข้อความสาธารณะของข่าว
 * - เหตุผลที่ AI ให้ต้องอ้าง sourceId ที่ถูกต้อง ไม่งั้นถูกทิ้ง
 */
export async function analyzePendingNews(
  symbols: string[],
  options: AnalyzeOptions = {},
): Promise<AnalyzeReport> {
  const now = options.now ?? new Date();
  const classify = options.classify ?? classifyNews;
  const maxCalls = options.maxCalls ?? aiCallLimit();
  const perSymbol = options.perSymbol ?? newsPerSymbol();
  const since = `${addDays(toIsoDate(now), -NEWS_WINDOW_DAYS)}T00:00:00.000Z`;

  const pending = listUnanalyzedNews(symbols, since);
  const report: AnalyzeReport = {
    pending: pending.length,
    cacheHits: 0,
    aiCalls: 0,
    analyzed: 0,
    failed: 0,
    droppedReasons: 0,
    quotaStopped: false,
  };
  const callsBySymbol = new Map<string, number>();

  for (const item of pending) {
    const hash = newsInputHash(item);
    const sourceIds = new Set([newsSourceId(item.id)]);

    const cached = findCachedAnalysis("news", hash);
    const cachedOutput = cached ? cachedOutputSchema.safeParse(cached.output) : null;
    if (cached && cachedOutput?.success) {
      const output: CachedOutput = cachedOutput.data;
      updateNewsAnalysis(item.id, {
        sentiment: output.sentiment,
        importance: output.importance,
        tags: output.tags,
        summary: output.summary,
        reasons: output.reasons,
        model: cached.model ?? cached.provider,
      });
      report.cacheHits += 1;
      report.analyzed += 1;
      continue;
    }

    const symbolCalls = callsBySymbol.get(item.symbol) ?? 0;
    if (report.quotaStopped || report.aiCalls >= maxCalls || symbolCalls >= perSymbol) continue;

    report.aiCalls += 1;
    callsBySymbol.set(item.symbol, symbolCalls + 1);

    try {
      const result = await classify({
        sourceId: newsSourceId(item.id),
        symbol: item.symbol,
        headline: item.headline,
        summary: item.summary,
        source: item.source,
        publishedAt: item.publishedAt,
      });

      const checked = validateSourcedReasons(result.value.reasons, sourceIds);
      report.droppedReasons += checked.dropped;
      const reasons: NewsReason[] = checked.valid;

      const output: CachedOutput = {
        sentiment: result.value.sentiment,
        importance: Math.round(result.value.importance),
        summary: result.value.summary,
        tags: result.value.tags,
        reasons,
      };

      updateNewsAnalysis(item.id, { ...output, model: result.model });
      recordAnalysis({
        symbol: item.symbol,
        asOf: item.publishedAt,
        kind: "news",
        provider: result.providerId,
        model: result.model,
        inputHash: hash,
        output,
      });
      report.analyzed += 1;
    } catch (error) {
      // เก็บเป็นข่าวดิบต่อ ลองใหม่รอบหน้าโดยไม่ต้องดึงข่าวซ้ำ
      report.failed += 1;
      if (isQuotaError(error)) report.quotaStopped = true;
    }
  }

  return report;
}
