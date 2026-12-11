import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import type { NewsItem } from "@/lib/domain/types";

export function Sentiment({ value, className }: { value: number; className?: string }) {
  const positive = value > 0.2;
  const negative = value < -0.2;
  return (
    <span
      className={cn(
        "caption-4 inline-flex items-center gap-1",
        positive ? "text-positive" : negative ? "text-negative" : "text-muted-foreground",
        className,
      )}
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          positive ? "bg-positive" : negative ? "bg-negative" : "bg-muted-foreground",
        )}
        aria-hidden
      />
      {positive ? "บวก" : negative ? "ลบ" : "กลาง"}
    </span>
  );
}

export function NewsList({
  items,
  showSymbol = true,
  clamp = true,
}: {
  items: NewsItem[];
  showSymbol?: boolean;
  clamp?: boolean;
}) {
  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="px-6 py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {showSymbol ? (
              <Link
                href={`/tickers/${item.symbol}`}
                className="num caption-3 rounded-md border border-border bg-surface px-2 py-1 text-foreground transition-colors duration-300 ease-base hover:bg-surface-raised focus-ring"
              >
                {item.symbol}
              </Link>
            ) : null}
            <Sentiment value={item.sentiment} />
            <span className="caption-5 text-muted-foreground">{item.source}</span>
            <span className="num caption-5 text-muted-foreground">{formatDate(item.publishedAt)}</span>
            {item.importance >= 4 ? (
              <span className="caption-4 text-caution">สำคัญสูง</span>
            ) : null}
          </div>

          {item.url ? (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="body-2 pretty mt-2 block rounded-md hover:underline hover:underline-offset-4 focus-ring"
            >
              {item.headline}
            </a>
          ) : (
            <p className="body-2 pretty mt-2">{item.headline}</p>
          )}
          {item.summary ? (
            <p
              className={cn(
                "body-6 pretty mt-1 text-muted-foreground",
                clamp && "line-clamp-2",
              )}
            >
              {item.summary}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
