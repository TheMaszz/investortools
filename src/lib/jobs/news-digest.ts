import { createHash } from "node:crypto";
import { getNewsDigestHash, upsertNewsDigest } from "@/lib/db/repositories/digests";
import { latestNews } from "@/lib/db/repositories/news";
import { getPortfolioSummary } from "@/lib/portfolio/service";
import { digestNews } from "@/lib/ai";
import type { JobStep } from "./daily";

const NEWS_WINDOW = 12;
const MAX_ITEMS = 5;

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

/**
 * คัดข่าวที่ควรอ่านและอธิบายผลต่อหุ้นที่ถือเป็นภาษาไทย ด้วยการเรียก AI ครั้งเดียวต่อรอบ
 * ข้ามการเรียกถ้าชุดข่าวและพอร์ตเหมือนเดิม เพื่อไม่เปลืองโควตา
 * ส่งให้ AI เฉพาะ ticker และข้อความข่าวสาธารณะ ไม่ส่งจำนวนหุ้น ต้นทุน มูลค่า น้ำหนักในพอร์ต หรือกลุ่มธุรกิจ
 */
export async function runNewsDigestStep(): Promise<JobStep> {
  const name = "digest";
  const portfolio = getPortfolioSummary();
  const holdings = portfolio.positions.map((position) => ({
    symbol: position.symbol.toUpperCase(),
  }));

  const seenHeadlines = new Set<string>();
  const news = latestNews(
    holdings.map((holding) => holding.symbol),
    NEWS_WINDOW,
  )
    .filter((item) => {
      const key = item.headline.trim().toLowerCase();
      if (seenHeadlines.has(key)) return false;
      seenHeadlines.add(key);
      return true;
    })
    .map((item) => ({
      id: item.id,
      symbol: item.symbol,
      source: item.source,
      publishedAt: item.publishedAt,
      headline: item.headline,
      summary: item.summary,
    }));

  if (news.length === 0) {
    return { name, status: "skipped", detail: "ยังไม่มีข่าวให้คัด" };
  }

  const date = isoDate(new Date());
  const inputHash = createHash("sha1")
    .update(
      JSON.stringify({
        news: news.map((item) => item.id),
        holdings: holdings.map((holding) => holding.symbol).sort(),
      }),
    )
    .digest("hex");

  if (getNewsDigestHash(date) === inputHash) {
    return { name, status: "skipped", detail: "ข่าวชุดเดิม ใช้สรุปที่สร้างไว้แล้ว" };
  }

  try {
    const result = await digestNews({ holdings, news });
    const newsIds = new Set(news.map((item) => item.id));
    const heldSymbols = new Set(holdings.map((holding) => holding.symbol));

    const items = result.value.items
      .filter((item) => newsIds.has(item.newsId))
      .map((item) => ({
        ...item,
        priority: Math.round(item.priority),
        impacts: item.impacts
          .map((impact) => ({ ...impact, symbol: impact.symbol.trim().toUpperCase() }))
          .filter((impact) => heldSymbols.has(impact.symbol)),
      }))
      .filter((item) => item.impacts.length > 0)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, MAX_ITEMS);

    upsertNewsDigest({
      date,
      overview: result.value.overview,
      items,
      model: result.model,
      inputHash,
    });

    return {
      name,
      status: "ok",
      detail: `คัดข่าวที่ควรอ่าน ${items.length} จาก ${news.length} รายการ · ${result.model}`,
    };
  } catch (error) {
    return {
      name,
      status: "failed",
      detail: `สรุปข่าวด้วย AI ไม่สำเร็จ: ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`,
    };
  }
}
