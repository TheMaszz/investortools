import { cn } from "@/lib/utils";
import { formatWeight } from "@/lib/format";

/**
 * One row of a weight list. The tick marks the limit, and the fill turns
 * amber past it, so a breach is visible without reading the number.
 */
export function LimitBar({
  label,
  sublabel,
  weight,
  limit,
  scale,
  caption,
}: {
  label: React.ReactNode;
  sublabel?: string;
  weight: number;
  limit: number;
  scale: number;
  caption?: string;
}) {
  const over = weight > limit;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="title-4">{label}</span>
          {sublabel ? (
            <span className="caption-5 truncate text-muted-foreground">{sublabel}</span>
          ) : null}
        </div>
        <span className={cn("num body-5 shrink-0", over ? "text-caution" : "text-foreground")}>
          {formatWeight(weight)}
        </span>
      </div>

      <div
        className="relative mt-2 h-2 w-full rounded-full bg-surface-raised"
        role="img"
        aria-label={`${formatWeight(weight)} จากเพดาน ${formatWeight(limit)}${over ? " เกินเพดาน" : ""}`}
      >
        <div
          className={cn(
            "grow-x h-full rounded-full",
            over ? "bg-caution" : "bg-foreground",
          )}
          style={{ width: `${Math.min(100, (weight / scale) * 100)}%` }}
        />
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-muted-foreground"
          style={{ left: `${(limit / scale) * 100}%` }}
          aria-hidden
        />
      </div>

      {caption ? <p className="num caption-5 mt-2 text-muted-foreground">{caption}</p> : null}
    </div>
  );
}
