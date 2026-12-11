import { getDb } from "../client";
import type { NewsItem, NewsReason } from "@/lib/domain/types";

interface NewsRow {
  id: number;
  symbol: string;
  published_at: string;
  source: string;
  headline: string;
  summary: string | null;
  url: string | null;
  sentiment: number;
  importance: number;
  tags: string;
  model: string | null;
  reasons: string | null;
}

function parseTags(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === "string") : [];
  } catch {
    return [];
  }
}

function parseReasons(value: string | null): NewsReason[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NewsReason =>
        typeof item === "object" &&
        item !== null &&
        ((item as NewsReason).kind === "entry" || (item as NewsReason).kind === "risk") &&
        typeof (item as NewsReason).text === 'string',
    );
  } catch {
    return [];
  }
}

function mapNews(row: NewsRow): NewsItem {
  return {
    id: row.id,
    symbol: row.symbol,
    publishedAt: row.published_at,
    source: row.source,
    headline: row.headline,
    summary: row.summary,
    url: row.url,
    sentiment: row.sentiment,
    importance: row.importance,
    tags: parseTags(row.tags),
    model: row.model,
    reasons: parseReasons(row.reasons),
  };
}

export function latestNews(symbols: string[], limit = 30): NewsItem[] {
  if (symbols.length === 0) return [];
  const placeholders = symbols.map(() => "?").join(",");
  const rows = getDb()
    .prepare(
      `SELECT * FROM news_items
       WHERE symbol IN (${placeholders})
       ORDER BY published_at DESC
       LIMIT ?`,
    )
    .all(...symbols, limit) as NewsRow[];
  return rows.map(mapNews);
}

export function newsForSymbol(symbol: string, limit = 12): NewsItem[] {
  const rows = getDb()
    .prepare("SELECT * FROM news_items WHERE symbol = ? ORDER BY published_at DESC LIMIT ?")
    .all(symbol, limit) as NewsRow[];
  return rows.map(mapNews);
}

export function newsByIds(ids: number[]): NewsItem[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  const rows = getDb()
    .prepare(`SELECT * FROM news_items WHERE id IN (${placeholders})`)
    .all(...ids) as NewsRow[];
  return rows.map(mapNews);
}

export interface NewNewsInput {
  symbol: string;
  publishedAt: string;
  source: string;
  headline: string;
  summary?: string | null;
  url?: string | null;
  sentiment?: number;
  importance?: number;
  tags?: string[];
  model?: string | null;
}

export function hasNews(symbol: string, publishedAt: string, headline: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM news_items
       WHERE symbol = ? AND published_at = ? AND headline = ?
       LIMIT 1`,
    )
    .get(symbol.toUpperCase(), publishedAt, headline);
  return Boolean(row);
}

/** คืนค่า true เมื่อเพิ่มข่าวใหม่จริง (ข่าวซ้ำจะถูกข้าม) */
export function insertNews(input: NewNewsInput): boolean {
  const result = getDb()
    .prepare(
      `INSERT INTO news_items (symbol, published_at, source, headline, summary, url, sentiment, importance, tags, model)
       SELECT @symbol, @publishedAt, @source, @headline, @summary, @url, @sentiment, @importance, @tags, @model
       WHERE NOT EXISTS (
         SELECT 1 FROM news_items
         WHERE symbol = @symbol AND published_at = @publishedAt AND headline = @headline
       )`,
    )
    .run({
      symbol: input.symbol.toUpperCase(),
      publishedAt: input.publishedAt,
      source: input.source,
      headline: input.headline,
      summary: input.summary ?? null,
      url: input.url ?? null,
      sentiment: input.sentiment ?? 0,
      importance: input.importance ?? 3,
      tags: JSON.stringify(input.tags ?? []),
      model: input.model ?? null,
    });
  return result.changes > 0;
}

export interface NewsAnalysisUpdate {
  sentiment: number;
  importance: number;
  tags: string[];
  summary: string;
  reasons: NewsReason[];
  model: string;
}

/** บันทึกผลวิเคราะห์ลงข่าวที่เก็บดิบไว้ก่อน (model เป็น null = ยังไม่เคยวิเคราะห์) */
export function updateNewsAnalysis(id: number, update: NewsAnalysisUpdate): void {
  getDb()
    .prepare(
      `UPDATE news_items
       SET sentiment = @sentiment, importance = @importance, tags = @tags,
           summary = @summary, reasons = @reasons, model = @model
       WHERE id = @id`,
    )
    .run({
      id,
      sentiment: update.sentiment,
      importance: Math.round(update.importance),
      tags: JSON.stringify(update.tags),
      summary: update.summary,
      reasons: JSON.stringify(update.reasons),
      model: update.model,
    });
}

/** ข่าวที่ยังไม่ผ่านการวิเคราะห์ (ใหม่สุดก่อน) ตั้งแต่เวลาที่ระบุ */
export function listUnanalyzedNews(symbols: string[], sinceIso: string, limit = 200): NewsItem[] {
  if (symbols.length === 0) return [];
  const placeholders = symbols.map(() => "?").join(",");
  const rows = getDb()
    .prepare(
      `SELECT * FROM news_items
       WHERE model IS NULL AND symbol IN (${placeholders}) AND published_at >= ?
       ORDER BY published_at DESC
       LIMIT ?`,
    )
    .all(...symbols.map((symbol) => symbol.toUpperCase()), sinceIso, limit) as NewsRow[];
  return rows.map(mapNews);
}

/** ข่าวของหุ้นตั้งแต่เวลาที่ระบุ ใหม่สุดก่อน ใช้คำนวณชั้นข่าวของสัญญาณ */
export function newsSince(symbol: string, sinceIso: string, limit = 60): NewsItem[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM news_items
       WHERE symbol = ? AND published_at >= ?
       ORDER BY published_at DESC
       LIMIT ?`,
    )
    .all(symbol.toUpperCase(), sinceIso, limit) as NewsRow[];
  return rows.map(mapNews);
}
