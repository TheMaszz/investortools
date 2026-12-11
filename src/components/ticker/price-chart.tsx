"use client";

import { useMemo, useState } from "react";
import {
  InteractiveChart,
  type ChartBand,
  type ChartLevel,
  type ChartPoint,
  type ChartRange,
  type ChartSeries,
} from "@/components/charts/interactive-chart";
import { formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

const RANGES: ChartRange[] = [
  { id: "1m", label: "1 เดือน", days: 30 },
  { id: "3m", label: "3 เดือน", days: 90 },
  { id: "all", label: "ทั้งหมด", days: null },
];

interface PriceChartProps {
  symbol: string;
  points: ChartPoint[];
  sma50: (number | null)[];
  stop: number | null;
  target: number | null;
  buyLow: number | null;
  buyHigh: number | null;
  avgCost: number | null;
}

function Toggle({
  pressed,
  onToggle,
  swatch,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  swatch: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      className={cn(
        "caption-3 inline-flex items-center gap-2 rounded-lg border px-3 py-1 transition-colors duration-300 ease-base focus-ring",
        pressed
          ? "border-border bg-surface-raised text-foreground"
          : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      <span
        className="h-0.5 w-3 rounded-full"
        style={{ backgroundColor: swatch, opacity: pressed ? 1 : 0.4 }}
        aria-hidden
      />
      {children}
    </button>
  );
}

export function PriceChart({
  symbol,
  points,
  sma50,
  stop,
  target,
  buyLow,
  buyHigh,
  avgCost,
}: PriceChartProps) {
  const [showAverage, setShowAverage] = useState(true);
  const [showPlan, setShowPlan] = useState(true);
  const [showCost, setShowCost] = useState(true);

  const hasPlan = stop != null || target != null || (buyLow != null && buyHigh != null);

  const series = useMemo<ChartSeries[]>(
    () =>
      showAverage
        ? [
            {
              id: "sma50",
              label: "ค่าเฉลี่ย 50 วัน",
              values: sma50,
              color: "var(--info)",
              dashed: false,
            },
          ]
        : [],
    [showAverage, sma50],
  );

  const levels = useMemo<ChartLevel[]>(() => {
    const next: ChartLevel[] = [];
    if (showPlan && target != null) {
      next.push({ id: "target", label: `เป้าหมาย ${formatUsd(target)}`, value: target, color: "var(--positive)" });
    }
    if (showPlan && stop != null) {
      next.push({ id: "stop", label: `จุดยอมแพ้ ${formatUsd(stop)}`, value: stop, color: "var(--negative)" });
    }
    if (showCost && avgCost != null) {
      next.push({ id: "cost", label: `ต้นทุน ${formatUsd(avgCost)}`, value: avgCost, color: "var(--muted-foreground)" });
    }
    return next;
  }, [showPlan, showCost, target, stop, avgCost]);

  const band = useMemo<ChartBand | null>(
    () =>
      showPlan && buyLow != null && buyHigh != null
        ? { low: buyLow, high: buyHigh, label: "โซนซื้อ", color: "var(--positive)" }
        : null,
    [showPlan, buyLow, buyHigh],
  );

  return (
    <InteractiveChart
      points={points}
      series={series}
      levels={levels}
      band={band}
      ranges={RANGES}
      initialRange="3m"
      height={320}
      formatValue={(value) => formatUsd(value)}
      formatAxis={(value) => (Math.abs(value) >= 20 ? `$${Math.round(value)}` : formatUsd(value))}
      ariaLabel={`ราคา ${symbol} ย้อนหลัง จาก ${formatUsd(points[0]?.value ?? 0)} ถึง ${formatUsd(points.at(-1)?.value ?? 0)}`}
      toolbar={
        <>
          <Toggle pressed={showAverage} onToggle={() => setShowAverage((value) => !value)} swatch="var(--info)">
            เฉลี่ย 50 วัน
          </Toggle>
          {hasPlan ? (
            <Toggle pressed={showPlan} onToggle={() => setShowPlan((value) => !value)} swatch="var(--positive)">
              แผนราคา
            </Toggle>
          ) : null}
          {avgCost != null ? (
            <Toggle pressed={showCost} onToggle={() => setShowCost((value) => !value)} swatch="var(--muted-foreground)">
              ต้นทุนของฉัน
            </Toggle>
          ) : null}
        </>
      }
    />
  );
}
