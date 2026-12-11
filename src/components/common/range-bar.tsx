import { cn } from "@/lib/utils";
import { formatPct, formatUsd } from "@/lib/format";

interface RangeBarProps {
  price: number | null;
  stop: number | null;
  target: number | null;
  buyLow?: number | null;
  buyHigh?: number | null;
  avgCost?: number | null;
  compact?: boolean;
  className?: string;
}

function percentFrom(price: number, level: number) {
  return ((level - price) / price) * 100;
}

/**
 * Where today's price sits between the stop and the target. The green band is
 * the buy zone and the hollow dot is the average cost.
 */
export function RangeBar({
  price,
  stop,
  target,
  buyLow,
  buyHigh,
  avgCost,
  compact = false,
  className,
}: RangeBarProps) {
  const marks = [price, stop, target, buyLow, buyHigh, avgCost].filter(
    (value): value is number => typeof value === "number",
  );
  if (price == null || marks.length < 2) return null;

  const low = Math.min(...marks);
  const high = Math.max(...marks);
  const span = high - low || 1;
  const pad = span * 0.08;
  const position = (value: number) => ((value - (low - pad)) / (span + pad * 2)) * 100;

  const summary = [
    `ราคา ${formatUsd(price)}`,
    stop != null ? `จุดยอมแพ้ ${formatUsd(stop)}` : null,
    target != null ? `เป้าหมาย ${formatUsd(target)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={cn("w-full", className)} role="img" aria-label={summary}>
      <div className={cn("relative", compact ? "h-4" : "h-6")}>
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-surface-raised" />

        {buyLow != null && buyHigh != null ? (
          <div
            className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-positive/40"
            style={{
              left: `${position(buyLow)}%`,
              width: `${Math.max(position(buyHigh) - position(buyLow), 1.5)}%`,
            }}
          />
        ) : null}

        {stop != null ? (
          <span
            className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-negative"
            style={{ left: `${position(stop)}%` }}
          />
        ) : null}
        {target != null ? (
          <span
            className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-positive"
            style={{ left: `${position(target)}%` }}
          />
        ) : null}

        {avgCost != null ? (
          <span
            className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-muted-foreground bg-background"
            style={{ left: `${position(avgCost)}%` }}
          />
        ) : null}

        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground"
          style={{ left: `${position(price)}%` }}
        />
      </div>

      {compact ? null : (
        <dl className="mt-3 grid grid-cols-3 gap-4">
          <div>
            <dt className="caption-5 text-muted-foreground">จุดยอมแพ้</dt>
            <dd className="num body-5 mt-1 text-negative">
              {stop != null ? formatUsd(stop) : "—"}
            </dd>
            {stop != null ? (
              <dd className="num caption-5 text-muted-foreground">
                {formatPct(percentFrom(price, stop))}
              </dd>
            ) : null}
          </div>
          <div className="text-center">
            <dt className="caption-5 text-muted-foreground">โซนซื้อ</dt>
            <dd className="num body-5 mt-1">
              {buyLow != null && buyHigh != null
                ? `${formatUsd(buyLow)} – ${formatUsd(buyHigh)}`
                : "—"}
            </dd>
          </div>
          <div className="text-right">
            <dt className="caption-5 text-muted-foreground">เป้าหมาย</dt>
            <dd className="num body-5 mt-1 text-positive">
              {target != null ? formatUsd(target) : "—"}
            </dd>
            {target != null ? (
              <dd className="num caption-5 text-muted-foreground">
                {formatPct(percentFrom(price, target))}
              </dd>
            ) : null}
          </div>
        </dl>
      )}
    </div>
  );
}
