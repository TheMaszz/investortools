import Link from "next/link";
import { Panel } from "@/components/common/panel";
import { RangeBar } from "@/components/common/range-bar";
import { SignalBadge } from "@/components/common/signal-badge";
import { formatPct, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Position } from "@/lib/domain/types";

function distanceToStop(position: Position) {
  const price = position.quote?.price ?? position.avgCost;
  const stop = position.signal?.stop;
  if (stop == null || price <= 0) return null;
  return ((price - stop) / price) * 100;
}

/** Every position with a plan, nearest to its stop first. */
export function LevelsBoard({ positions }: { positions: Position[] }) {
  const planned = positions
    .filter((position) => position.signal?.stop != null || position.signal?.target != null)
    .sort((a, b) => (distanceToStop(a) ?? 999) - (distanceToStop(b) ?? 999));

  if (planned.length === 0) return null;

  return (
    <Panel
      title="แผนราคาของแต่ละสถานะ"
      description="เรียงจากใกล้จุดยอมแพ้ที่สุด จุดขาวคือราคาตอนนี้ วงกลมกลวงคือต้นทุนของคุณ"
      flush
    >
      <ul className="divide-y divide-border">
        {planned.map((position) => {
          const signal = position.signal!;
          const price = position.quote?.price ?? position.avgCost;
          const toStop = distanceToStop(position);
          const toTarget =
            signal.target != null && price > 0 ? ((signal.target - price) / price) * 100 : null;
          const close = toStop != null && toStop <= 5;

          return (
            <li key={position.id}>
              <Link
                href={`/tickers/${position.symbol}`}
                className="grid grid-cols-[88px_1fr] items-center gap-x-4 gap-y-2 px-6 py-4 transition-colors duration-300 ease-base hover:bg-surface/60 focus-ring sm:grid-cols-[88px_1fr_160px]"
              >
                <div>
                  <p className="num title-4">{position.symbol}</p>
                  <SignalBadge action={signal.action} className="mt-1" />
                </div>

                <RangeBar
                  compact
                  price={price}
                  stop={signal.stop}
                  target={signal.target}
                  buyLow={signal.buyZoneLow}
                  buyHigh={signal.buyZoneHigh}
                  avgCost={position.avgCost}
                />

                <div className="num caption-5 col-span-2 flex justify-between gap-4 sm:col-span-1 sm:flex-col sm:items-end sm:gap-0">
                  <span className={cn(close ? "text-caution" : "text-muted-foreground")}>
                    {signal.stop != null
                      ? `ยอมแพ้ ${formatUsd(signal.stop)} (${formatPct(-(toStop ?? 0), { digits: 1 })})`
                      : "ไม่มีจุดยอมแพ้"}
                  </span>
                  <span className="text-muted-foreground">
                    {signal.target != null && toTarget != null
                      ? `เป้า ${formatUsd(signal.target)} (${formatPct(toTarget, { digits: 1 })})`
                      : "ไม่มีเป้าหมาย"}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
