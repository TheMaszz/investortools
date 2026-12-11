import { getDb } from "../client";
import type { DailyBrief, DailyBriefItem } from "@/lib/domain/types";

interface BriefRow {
  id: number;
  brief_date: string;
  summary: string;
  items: string;
  created_at: string;
}

function parseItems(value: string): DailyBriefItem[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DailyBriefItem =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as DailyBriefItem).text === "string" &&
        typeof (item as DailyBriefItem).kind === "string",
    );
  } catch {
    return [];
  }
}

export function latestBrief(): DailyBrief | null {
  const row = getDb()
    .prepare("SELECT * FROM daily_briefs ORDER BY brief_date DESC LIMIT 1")
    .get() as BriefRow | undefined;
  if (!row) return null;

  return {
    id: row.id,
    date: row.brief_date,
    summary: row.summary,
    items: parseItems(row.items),
    createdAt: row.created_at,
  };
}

export function upsertBrief(input: {
  date: string;
  summary: string;
  items: DailyBriefItem[];
}): void {
  getDb()
    .prepare(
      `INSERT INTO daily_briefs (brief_date, summary, items)
       VALUES (@date, @summary, @items)
       ON CONFLICT(brief_date) DO UPDATE SET
         summary = excluded.summary,
         items = excluded.items`,
    )
    .run({
      date: input.date,
      summary: input.summary,
      items: JSON.stringify(input.items),
    });
}
