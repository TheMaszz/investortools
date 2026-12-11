import Link from "next/link";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { EVENT_KIND_LABEL } from "@/lib/format";
import type { CalendarEvent } from "@/lib/domain/types";

/** Date tile on the left, what and why on the right. */
export function EventList({
  events,
  limit,
  flush = false,
}: {
  events: CalendarEvent[];
  limit?: number;
  flush?: boolean;
}) {
  const items = limit ? events.slice(0, limit) : events;

  return (
    <ul className={flush ? "divide-y divide-border" : "flex flex-col gap-4"}>
      {items.map((event) => {
        const date = new Date(`${event.date.slice(0, 10)}T00:00:00`);
        return (
          <li
            key={`${event.date}-${event.title}`}
            className={flush ? "flex items-start gap-4 px-6 py-4" : "flex items-start gap-4"}
          >
            <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-border bg-surface py-1">
              <span className="num title-3 leading-none">{format(date, "d")}</span>
              <span className="caption-5 text-muted-foreground">
                {format(date, "MMM", { locale: th })}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="body-5">{event.title}</p>
                {event.symbol ? (
                  <Link
                    href={`/tickers/${event.symbol}`}
                    className="num caption-4 rounded-md border border-border px-2 py-0.5 text-muted-foreground transition-colors duration-300 ease-base hover:text-foreground focus-ring"
                  >
                    {event.symbol}
                  </Link>
                ) : null}
              </div>
              <p className="caption-5 pretty mt-1 text-muted-foreground">
                {EVENT_KIND_LABEL[event.kind]}
                {event.detail ? ` · ${event.detail}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
