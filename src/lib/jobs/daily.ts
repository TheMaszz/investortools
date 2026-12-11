import { getDb } from "@/lib/db/client";
import { listHoldings } from "@/lib/db/repositories/holdings";
import { upsertQuote } from "@/lib/db/repositories/quotes";
import { hasNews, insertNews } from "@/lib/db/repositories/news";
import { upsertBrief } from "@/lib/db/repositories/briefs";
import { fetchCompanyNews, fetchQuote } from "@/lib/providers/finnhub";
import { getAppConfig } from "@/lib/settings/app-config";
import { BENCHMARK_SYMBOL } from "@/config/scoring";
import { analyzePendingNews } from "./analyze-news";
import { backfillPrices, summarizeBackfill } from "./backfill-prices";
import { buildBriefFromSignals } from "./brief";
import { refreshFundamentals, summarizeFundamentals } from "./fundamentals";
import { runNewsDigestStep } from "./news-digest";
import { summarizeOutcomes, trackOutcomes } from "./outcomes";
import { generateSignals, summarizeSignals, type SymbolSignalResult } from "./signals";

export type JobStepStatus = "ok" | "skipped" | "failed";

export interface JobStep {
  name: string;
  status: JobStepStatus;
  detail: string;
}

export interface JobReport {
  startedAt: string;
  finishedAt: string;
  status: "ok" | "partial" | "skipped";
  steps: JobStep[];
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function runPriceBackfillStep(symbols: string[]): Promise<JobStep> {
  if (!getAppConfig().data.tiingoApiKey) {
    return { name: "prices", status: "skipped", detail: "ยังไม่ได้ตั้ง TIINGO_API_KEY" };
  }
  try {
    // SPY เป็นตัวเทียบตลาดของสมุดสัญญาณ จึงดึงไปพร้อมหุ้นในพอร์ต
    const summary = summarizeBackfill(await backfillPrices([...symbols, BENCHMARK_SYMBOL]));
    return { name: "prices", ...summary };
  } catch (error) {
    return { name: "prices", status: "failed", detail: messageOf(error) };
  }
}

async function runAnalyzeNewsStep(symbols: string[]): Promise<JobStep> {
  try {
    const report = await analyzePendingNews(symbols);
    if (report.pending === 0) {
      return { name: "analyze", status: "skipped", detail: "ไม่มีข่าวที่รอวิเคราะห์" };
    }
    const parts = [
      `ข่าวรอวิเคราะห์ ${report.pending} · วิเคราะห์แล้ว ${report.analyzed} (ใช้แคช ${report.cacheHits} · เรียก AI ${report.aiCalls})`,
    ];
    if (report.droppedReasons > 0) parts.push(`ทิ้งเหตุผลที่ที่มาไม่ถูกต้อง ${report.droppedReasons}`);
    if (report.quotaStopped) parts.push("โควตา AI เต็ม หยุดวิเคราะห์ที่เหลือ");
    if (report.failed > 0) parts.push(`ล้มเหลว ${report.failed} (เก็บเป็นข่าวดิบ)`);
    // ทุกการเรียกล้มเหลวและไม่มีผลเลยจึงนับว่า failed
    const failedAll = report.analyzed === 0 && report.failed > 0;
    return {
      name: "analyze",
      status: failedAll ? "failed" : "ok",
      detail: `${parts.join(" · ")} · AI provider: ${getAppConfig().ai.provider}`,
    };
  } catch (error) {
    return { name: "analyze", status: "failed", detail: messageOf(error) };
  }
}

async function runFundamentalsStep(symbols: string[]): Promise<JobStep> {
  if (!getAppConfig().data.secUserAgent) {
    return { name: "fundamentals", status: "skipped", detail: "ยังไม่ได้ตั้ง SEC_USER_AGENT" };
  }
  try {
    return { name: "fundamentals", ...summarizeFundamentals(await refreshFundamentals(symbols)) };
  } catch (error) {
    return { name: "fundamentals", status: "failed", detail: messageOf(error) };
  }
}

/**
 * งานรายวัน: ราคาย้อนหลัง ราคา ข่าว วิเคราะห์ข่าว งบ สัญญาณ ติดตามผล แล้วประกอบสรุปเช้า
 * ขั้นที่ไม่มี key หรือไม่มีข้อมูลจะถูกข้ามอย่างชัดเจนและรายงานใน JobReport
 */
export async function runDailyJob(): Promise<JobReport> {
  const startedAt = new Date().toISOString();
  const steps: JobStep[] = [];
  const appConfig = getAppConfig();
  const holdings = listHoldings();
  const symbols = [...new Set(holdings.map((holding) => holding.symbol))];

  if (symbols.length === 0) {
    steps.push({
      name: "portfolio",
      status: "skipped",
      detail: "ยังไม่มีหุ้นในพอร์ต",
    });
    return finish("skipped");
  }

  steps.push(await runPriceBackfillStep(symbols));

  if (!appConfig.data.finnhubApiKey) {
    steps.push({
      name: "quotes",
      status: "skipped",
      detail: "ยังไม่ได้ตั้ง FINNHUB_API_KEY",
    });
  } else {
    let ok = 0;
    let failed = 0;
    for (const symbol of symbols) {
      try {
        const quote = await fetchQuote(symbol);
        if (quote.price > 0) {
          upsertQuote({
            symbol,
            asOf: new Date().toISOString(),
            price: quote.price,
            changePct: quote.changePct,
          });
          ok += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
      await sleep(1100);
    }
    steps.push({
      name: "quotes",
      status: failed === 0 ? "ok" : ok > 0 ? "ok" : "failed",
      detail: `อัปเดตราคา ${ok} จาก ${symbols.length} ตัว${failed ? ` · ล้มเหลว ${failed}` : ""}`,
    });
  }

  if (!appConfig.data.finnhubApiKey) {
    steps.push({
      name: "news",
      status: "skipped",
      detail: "ยังไม่ได้ตั้ง FINNHUB_API_KEY",
    });
  } else {
    const today = new Date();
    const from = isoDate(new Date(today.getTime() - 3 * 86_400_000));
    const to = isoDate(today);
    let fetched = 0;
    let stored = 0;
    let failedSymbols = 0;

    // ขั้นนี้เก็บข่าวดิบอย่างเดียว การวิเคราะห์ด้วย AI แยกไปขั้น analyze (ใช้แคชและเพดานการเรียก)
    for (const symbol of symbols) {
      try {
        const news = await fetchCompanyNews(symbol, from, to);
        fetched += news.length;
        for (const item of news.slice(0, 5)) {
          const publishedAt = new Date(item.datetime * 1000).toISOString();
          if (hasNews(symbol, publishedAt, item.headline)) continue;
          const inserted = insertNews({
            symbol,
            publishedAt,
            source: item.source,
            headline: item.headline,
            summary: (item.summary ?? "").slice(0, 400),
            url: item.url,
          });
          if (inserted) stored += 1;
        }
      } catch {
        // ข้าม symbol ที่ดึงข่าวไม่ได้ แล้วรายงานในสรุปขั้นตอน
        failedSymbols += 1;
      }
      await sleep(1100);
    }

    const allFailed = failedSymbols === symbols.length;
    steps.push({
      name: "news",
      status: allFailed ? "failed" : "ok",
      detail: allFailed
        ? `ดึงข่าวไม่สำเร็จทั้ง ${symbols.length} ตัว`
        : `ดึงข่าว ${fetched} รายการ · เก็บใหม่ ${stored}${failedSymbols ? ` · ดึงไม่ได้ ${failedSymbols} ตัว` : ""}`,
    });
  }

  steps.push(await runAnalyzeNewsStep(symbols));
  steps.push(await runNewsDigestStep());
  steps.push(await runFundamentalsStep(symbols));

  let signalResults: SymbolSignalResult[] = [];
  try {
    signalResults = generateSignals(symbols, new Date(), appConfig.scoring);
    steps.push({ name: "signals", ...summarizeSignals(signalResults) });
  } catch (error) {
    steps.push({ name: "signals", status: "failed", detail: messageOf(error) });
  }

  try {
    steps.push({ name: "outcomes", ...summarizeOutcomes(trackOutcomes()) });
  } catch (error) {
    steps.push({ name: "outcomes", status: "failed", detail: messageOf(error) });
  }

  if (signalResults.length > 0) {
    const brief = buildBriefFromSignals(signalResults);
    upsertBrief({ date: isoDate(new Date()), summary: brief.summary, items: brief.items });
    steps.push({ name: "brief", status: "ok", detail: brief.summary });
  } else {
    steps.push({ name: "brief", status: "skipped", detail: "ไม่มีผลสัญญาณให้สรุป" });
  }

  return finish(
    steps.some((step) => step.status === "failed")
      ? "partial"
      : steps.every((step) => step.status === "skipped")
        ? "skipped"
        : "ok",
  );

  function finish(status: JobReport["status"]): JobReport {
    const finishedAt = new Date().toISOString();
    getDb()
      .prepare(
        `INSERT INTO job_runs (job, started_at, finished_at, status, detail)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        "daily",
        startedAt,
        finishedAt,
        status,
        JSON.stringify(steps.map((step) => `${step.name}:${step.status}`)),
      );

    return { startedAt, finishedAt, status, steps };
  }
}
