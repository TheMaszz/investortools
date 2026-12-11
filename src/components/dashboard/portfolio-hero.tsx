"use client";

import { useState } from "react";
import {
  InteractiveChart,
  type ChartPoint,
  type ChartRange,
} from "@/components/charts/interactive-chart";
import { Delta } from "@/components/common/delta";
import { StatCell, StatStrip } from "@/components/common/stat";
import { formatDate, formatPct, formatThb, formatUsd, toneForNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const RANGES: ChartRange[] = [
  { id: "1m", label: "1 เดือน", days: 30 },
  { id: "3m", label: "3 เดือน", days: 90 },
  { id: "all", label: "ทั้งหมด", days: null },
];

interface PortfolioHeroProps {
  value: number;
  costBasis: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  dayChangePct: number;
  positionCount: number;
  sectorCount: number;
  points: ChartPoint[];
  thbRate: number | null;
}

export function PortfolioHero({
  value,
  costBasis,
  pnl,
  pnlPct,
  dayChange,
  dayChangePct,
  positionCount,
  sectorCount,
  points,
  thbRate,
}: PortfolioHeroProps) {
  const [hover, setHover] = useState<{ point: ChartPoint; first: ChartPoint } | null>(null);

  const shownValue = hover ? hover.point.value : value;
  const sincePct =
    hover && hover.first.value > 0
      ? ((hover.point.value - hover.first.value) / hover.first.value) * 100
      : null;

  return (
    <section
      aria-label="มูลค่าพอร์ต"
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface-warm"
    >
      <div className="px-6 pt-6">
        <p className="caption-4 text-muted-foreground">
          {hover ? `มูลค่าพอร์ต ณ ${formatDate(hover.point.date)}` : "มูลค่าพอร์ตตอนนี้"}
        </p>
        <p className="num heading-3 mt-1">{formatUsd(shownValue)}</p>
        {thbRate ? (
          <p className="num caption-2 text-muted-foreground">{formatThb(shownValue, thbRate)}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          {sincePct != null ? (
            <Delta value={sincePct} text={`${formatPct(sincePct)} จากต้นช่วง`} className="body-5" />
          ) : (
            <>
              <Delta
                value={dayChange}
                text={`${formatUsd(Math.abs(dayChange))} (${formatPct(dayChangePct)}) วันนี้`}
                className="body-5"
              />
              <span className={cn("num caption-2", toneForNumber(pnl))}>
                กำไรสะสม {formatUsd(pnl, { signed: true })} ({formatPct(pnlPct)})
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col px-6 pt-6 pb-4">
        <InteractiveChart
          points={points}
          ranges={RANGES}
          initialRange="3m"
          height="fill"
          minHeight={248}
          formatValue={(next) => formatUsd(next)}
          formatAxis={(next) => formatUsd(next, { compact: true })}
          ariaLabel={`มูลค่าพอร์ตย้อนหลัง จาก ${formatUsd(points[0]?.value ?? 0)} ถึง ${formatUsd(points.at(-1)?.value ?? 0)}`}
          onHoverChange={(point, first) => setHover(point ? { point, first } : null)}
        />
        <p className="caption-5 pretty mt-2 text-muted-foreground">
          คิดจากจำนวนหุ้นที่ถืออยู่ตอนนี้ ใช้ดูทิศทาง ไม่ใช่ผลตอบแทนจริงของพอร์ต
        </p>
      </div>

      <StatStrip className="grid-cols-2 rounded-none border-t border-border sm:grid-cols-4">
        <StatCell className="bg-surface-warm">
          <p className="caption-4 text-muted-foreground">ต้นทุนรวม</p>
          <p className="num title-3 mt-1">{formatUsd(costBasis)}</p>
          {thbRate ? (
            <p className="num caption-5 text-muted-foreground">{formatThb(costBasis, thbRate)}</p>
          ) : null}
        </StatCell>
        <StatCell className="bg-surface-warm">
          <p className="caption-4 text-muted-foreground">กำไรสะสม</p>
          <p className={cn("num title-3 mt-1", toneForNumber(pnl))}>
            {formatUsd(pnl, { signed: true })}
          </p>
          {thbRate ? (
            <p className={cn("num caption-5", toneForNumber(pnl))}>
              {formatThb(pnl, thbRate, { signed: true })}
            </p>
          ) : null}
        </StatCell>
        <StatCell className="bg-surface-warm">
          <p className="caption-4 text-muted-foreground">เปลี่ยนวันนี้</p>
          <p className={cn("num title-3 mt-1", toneForNumber(dayChange))}>
            {formatUsd(dayChange, { signed: true })}
          </p>
          {thbRate ? (
            <p className={cn("num caption-5", toneForNumber(dayChange))}>
              {formatThb(dayChange, thbRate, { signed: true })}
            </p>
          ) : null}
        </StatCell>
        <StatCell className="bg-surface-warm">
          <p className="caption-4 text-muted-foreground">สถานะ</p>
          <p className="num title-3 mt-1">
            {positionCount}
            <span className="caption-5 ml-2 text-muted-foreground">{sectorCount} กลุ่ม</span>
          </p>
        </StatCell>
      </StatStrip>
    </section>
  );
}
