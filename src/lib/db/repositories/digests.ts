import { z } from "zod";
import { getDb } from "../client";
import { newsByIds } from "./news";
import type { NewsDigest, NewsDigestItem } from "@/lib/domain/types";

interface DigestRow {
  digest_date: string;
  overview: string;
  items: string;
  model: string | null;
  input_hash: string | null;
  created_at: string;
}

const storedItemsSchema = z.array(
  z.object({
    newsId: z.number(),
    headlineTh: z.string(),
    whatHappened: z.string(),
    priority: z.number(),
    impacts: z.array(
      z.object({
        symbol: z.string(),
        direction: z.enum(["positive", "negative", "mixed", "neutral"]),
        how: z.string(),
      }),
    ),
  }),
);

type StoredItem = z.infer<typeof storedItemsSchema>[number];

function parseItems(value: string): StoredItem[] {
  try {
    const parsed = storedItemsSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function latestNewsDigest(): NewsDigest | null {
  const row = getDb()
    .prepare("SELECT * FROM news_digests ORDER BY digest_date DESC LIMIT 1")
    .get() as DigestRow | undefined;
  if (!row) return null;

  const stored = parseItems(row.items);
  const sources = new Map(newsByIds(stored.map((item) => item.newsId)).map((news) => [news.id, news]));

  const items: NewsDigestItem[] = stored.map((item) => {
    const news = sources.get(item.newsId);
    return {
      ...item,
      news: news
        ? {
            headline: news.headline,
            source: news.source,
            url: news.url,
            publishedAt: news.publishedAt,
          }
        : null,
    };
  });

  return {
    date: row.digest_date,
    overview: row.overview,
    items,
    model: row.model,
    createdAt: row.created_at,
  };
}

export function getNewsDigestHash(date: string): string | null {
  const row = getDb()
    .prepare("SELECT input_hash FROM news_digests WHERE digest_date = ?")
    .get(date) as { input_hash: string | null } | undefined;
  return row?.input_hash ?? null;
}

export function upsertNewsDigest(input: {
  date: string;
  overview: string;
  items: StoredItem[];
  model: string | null;
  inputHash: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO news_digests (digest_date, overview, items, model, input_hash)
       VALUES (@date, @overview, @items, @model, @inputHash)
       ON CONFLICT(digest_date) DO UPDATE SET
         overview = excluded.overview,
         items = excluded.items,
         model = excluded.model,
         input_hash = excluded.input_hash,
         created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    )
    .run({
      date: input.date,
      overview: input.overview,
      items: JSON.stringify(input.items),
      model: input.model,
      inputHash: input.inputHash,
    });
}
