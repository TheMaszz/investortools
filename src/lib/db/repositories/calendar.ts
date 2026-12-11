import { getDb } from "../client";
import type { CalendarEvent } from "@/lib/domain/types";

interface CalendarRow {
  id: number;
  event_date: string;
  kind: CalendarEvent["kind"];
  symbol: string | null;
  title: string;
  detail: string | null;
  created_at: string;
}

function mapEvent(row: CalendarRow): CalendarEvent {
  return {
    date: row.event_date,
    kind: row.kind,
    symbol: row.symbol,
    title: row.title,
    detail: row.detail,
  };
}

export function upcomingEvents(fromDate: string, limit = 12): CalendarEvent[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM calendar_events
       WHERE event_date >= ?
       ORDER BY event_date ASC, id ASC
       LIMIT ?`,
    )
    .all(fromDate, limit) as CalendarRow[];
  return rows.map(mapEvent);
}

export function insertEvent(input: Omit<CalendarEvent, "date"> & { date: string }): void {
  getDb()
    .prepare(
      `INSERT INTO calendar_events (event_date, kind, symbol, title, detail)
       VALUES (@date, @kind, @symbol, @title, @detail)`,
    )
    .run({
      date: input.date,
      kind: input.kind,
      symbol: input.symbol,
      title: input.title,
      detail: input.detail,
    });
}
