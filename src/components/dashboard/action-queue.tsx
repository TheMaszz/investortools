import Link from "next/link";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { Panel } from "@/components/common/panel";
import { ConfidenceRing, SignalBadge } from "@/components/common/signal-badge";
import { TextLink } from "@/components/common/link-button";
import { formatPct, formatUsd } from "@/lib/format";
import type { Position, Signal } from "@/lib/domain/types";

const PRIORITY: Record<Signal["action"], number> = {
  sell: 4,
  trim: 3,
  buy: 2,
  hold: 1,
};

export function pickDecisions(positions: Position[], limit = 5) {
  return positions
    .filter((position) => position.signal && position.signal.action !== "hold")
    .sort((a, b) => {
      const left = a.signal!;
      const right = b.signal!;
      return PRIORITY[right.action] - PRIORITY[left.action] || right.confidence - left.confidence;
    })
    .slice(0, limit);
}

export function ActionQueue({ positions }: { positions: Position[] }) {
  const decisions = pickDecisions(positions);
  const holdCount = positions.filter((position) => position.signal?.action === "hold").length;
  const noSignalCount = positions.filter((position) => !position.signal).length;

  return (
    <Panel
      title="ต้องตัดสินใจวันนี้"
      description={
        decisions.length > 0
          ? `${decisions.length} จาก ${positions.length} สถานะมีสัญญาณที่ไม่ใช่ถือต่อ`
          : undefined
      }
      action={<TextLink href="/portfolio">ทุกสถานะ</TextLink>}
      flush
      className="h-full"
    >
      {decisions.length > 0 ? (
        <ul className="divide-y divide-border">
          {decisions.map((position, index) => {
            const signal = position.signal!;
            const price = position.quote?.price ?? position.avgCost;
            const toStop =
              signal.stop != null && price > 0 ? ((signal.stop - price) / price) * 100 : null;

            return (
              <li key={position.id}>
                <Link
                  href={`/tickers/${position.symbol}`}
                  className="reveal group block px-6 py-4 transition-colors duration-300 ease-base hover:bg-surface/60 focus-ring"
                  style={{ "--reveal-index": index } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="num title-3 text-foreground group-hover:underline group-hover:underline-offset-4">
                        {position.symbol}
                      </span>
                      <SignalBadge action={signal.action} />
                    </div>
                    <ConfidenceRing value={signal.confidence} />
                  </div>

                  <p className="caption-2 pretty mt-2 line-clamp-2 text-muted-foreground">
                    {signal.summary ?? signal.entryReasons[0] ?? "ยังไม่มีเหตุผลประกอบ"}
                  </p>

                  <div className="num caption-5 mt-2 flex items-center justify-between text-muted-foreground">
                    <span>{formatUsd(price)}</span>
                    {toStop != null ? (
                      <span>
                        ห่างจุดยอมแพ้ {formatPct(Math.abs(toStop), { signed: false, digits: 1 })}
                      </span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <CheckCircle size={28} weight="fill" className="text-positive" aria-hidden />
          <p className="title-3 mt-3">ไม่มีเรื่องที่ต้องตัดสินใจ</p>
          <p className="body-6 pretty mt-1 max-w-xs text-muted-foreground">
            ทุกสถานะที่มีสัญญาณอยู่ในกรอบแผนเดิม
          </p>
        </div>
      )}

      {holdCount + noSignalCount > 0 ? (
        <p className="caption-5 border-t border-border px-6 py-3 text-muted-foreground">
          ถือต่อ {holdCount} ตัว
          {noSignalCount > 0 ? ` · ยังไม่มีสัญญาณ ${noSignalCount} ตัว` : ""}
        </p>
      ) : null}
    </Panel>
  );
}
