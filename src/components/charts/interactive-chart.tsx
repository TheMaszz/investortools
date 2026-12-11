"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface ChartPoint {
  date: string;
  value: number;
}

export interface ChartSeries {
  id: string;
  label: string;
  values: (number | null)[];
  color: string;
  dashed?: boolean;
}

export interface ChartLevel {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface ChartBand {
  low: number;
  high: number;
  label: string;
  color: string;
}

export interface ChartRange {
  id: string;
  label: string;
  days: number | null;
}

interface InteractiveChartProps {
  points: ChartPoint[];
  series?: ChartSeries[];
  levels?: ChartLevel[];
  band?: ChartBand | null;
  ranges: ChartRange[];
  initialRange: string;
  /** Fixed height in pixels, or "fill" to take the space the parent leaves. */
  height?: number | "fill";
  minHeight?: number;
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
  ariaLabel: string;
  toolbar?: ReactNode;
  onHoverChange?: (point: ChartPoint | null, first: ChartPoint) => void;
}

const PADDING = { top: 12, right: 56, bottom: 28, left: 0 };

function useMeasuredSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const observerRef = useRef<ResizeObserver | null>(null);

  const ref = useCallback((node: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node) return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const next = {
        width: Math.floor(rect?.width ?? 0),
        height: Math.floor(rect?.height ?? 0),
      };
      setSize((current) =>
        current.width === next.width && current.height === next.height
          ? current
          : next,
      );
    });
    observer.observe(node);
    observerRef.current = observer;
  }, []);

  return [ref, size] as const;
}

function niceTicks(min: number, max: number, count = 4) {
  const step = (max - min) / count;
  return Array.from({ length: count + 1 }, (_, index) => min + step * index);
}

export function InteractiveChart({
  points,
  series = [],
  levels = [],
  band = null,
  ranges,
  initialRange,
  height: heightProp = 280,
  minHeight = 240,
  formatValue,
  formatAxis,
  ariaLabel,
  toolbar,
  onHoverChange,
}: InteractiveChartProps) {
  const [measureRef, size] = useMeasuredSize();
  const width = size.width;
  const fill = heightProp === "fill";
  const height = fill ? Math.max(size.height, minHeight) : heightProp;
  const [rangeId, setRangeId] = useState(initialRange);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const range = ranges.find((item) => item.id === rangeId) ?? ranges[0];

  const startIndex = useMemo(() => {
    if (!range?.days || points.length === 0) return 0;
    const lastTime = new Date(points[points.length - 1].date).getTime();
    const cutoff = lastTime - range.days * 86_400_000;
    const found = points.findIndex(
      (point) => new Date(point.date).getTime() >= cutoff,
    );
    return found === -1 ? 0 : found;
  }, [points, range]);

  const visible = useMemo(() => points.slice(startIndex), [points, startIndex]);
  const visibleSeries = useMemo(
    () =>
      series.map((item) => ({
        ...item,
        values: item.values.slice(startIndex),
      })),
    [series, startIndex],
  );

  const plotWidth = Math.max(width - PADDING.left - PADDING.right, 0);
  const plotHeight = height - PADDING.top - PADDING.bottom;

  const domain = useMemo(() => {
    const values: number[] = visible.map((point) => point.value);
    for (const item of visibleSeries) {
      for (const value of item.values) if (value != null) values.push(value);
    }
    for (const level of levels) values.push(level.value);
    if (band) values.push(band.low, band.high);
    if (values.length === 0) return { min: 0, max: 1 };

    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min || max * 0.02 || 1) * 0.08;
    return { min: min - pad, max: max + pad };
  }, [visible, visibleSeries, levels, band]);

  const xFor = useCallback(
    (index: number) =>
      PADDING.left +
      (visible.length <= 1 ? 0 : (index / (visible.length - 1)) * plotWidth),
    [visible.length, plotWidth],
  );
  const yFor = useCallback(
    (value: number) =>
      PADDING.top +
      (1 - (value - domain.min) / (domain.max - domain.min)) * plotHeight,
    [domain, plotHeight],
  );

  const first = visible[0];
  const last = visible[visible.length - 1];
  const rising = first && last ? last.value >= first.value : true;
  const lineColor = rising ? "var(--positive)" : "var(--negative)";

  const linePath = visible
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"}${xFor(index).toFixed(1)},${yFor(point.value).toFixed(1)}`,
    )
    .join(" ");
  const areaPath = visible.length
    ? `${linePath} L${xFor(visible.length - 1).toFixed(1)},${PADDING.top + plotHeight} L${xFor(0).toFixed(1)},${PADDING.top + plotHeight} Z`
    : "";

  function seriesPath(values: (number | null)[]) {
    let path = "";
    let pen = false;
    values.forEach((value, index) => {
      if (value == null) {
        pen = false;
        return;
      }
      path += `${pen ? "L" : "M"}${xFor(index).toFixed(1)},${yFor(value).toFixed(1)} `;
      pen = true;
    });
    return path.trim();
  }

  const updateHover = useCallback(
    (index: number | null) => {
      setHoverIndex(index);
      if (!onHoverChange || !first) return;
      onHoverChange(index == null ? null : (visible[index] ?? null), first);
    },
    [onHoverChange, first, visible],
  );

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || visible.length < 2 || plotWidth <= 0) return;
    const x = event.clientX - rect.left - PADDING.left;
    const ratio = Math.min(1, Math.max(0, x / plotWidth));
    updateHover(Math.round(ratio * (visible.length - 1)));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (visible.length < 2) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const current = hoverIndex ?? visible.length - 1;
      const next = event.key === "ArrowLeft" ? current - 1 : current + 1;
      updateHover(Math.min(visible.length - 1, Math.max(0, next)));
    } else if (event.key === "Escape") {
      updateHover(null);
    }
  }

  function changeRange(id: string) {
    setRangeId(id);
    updateHover(null);
  }

  const hovered = hoverIndex != null ? visible[hoverIndex] : null;
  const hoveredX = hoverIndex != null ? xFor(hoverIndex) : 0;
  const ticks = niceTicks(domain.min, domain.max, 4);
  const xLabels = visible.length
    ? Array.from(
        new Set([0, Math.floor((visible.length - 1) / 2), visible.length - 1]),
      )
    : [];

  const tooltipWidth = 168;
  const tooltipLeft = Math.min(
    Math.max(hoveredX - tooltipWidth / 2, 0),
    Math.max(width - PADDING.right - tooltipWidth, 0),
  );

  return (
    <div className={cn(fill && "flex min-h-0 flex-1 flex-col")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
        <div
          role="group"
          aria-label="ช่วงเวลา"
          className="inline-flex gap-1 rounded-lg border border-border bg-background p-1"
        >
          {ranges.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => changeRange(item.id)}
              aria-pressed={item.id === range?.id}
              className={cn(
                "caption-3 rounded-md px-3 py-1 transition-colors duration-300 ease-base focus-ring",
                item.id === range?.id
                  ? "bg-surface-raised text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={measureRef}
        className={cn(
          "relative w-full touch-pan-y select-none focus-ring rounded-lg",
          fill && "min-h-0 flex-1",
        )}
        style={fill ? { minHeight } : { height }}
        tabIndex={0}
        role="group"
        aria-label={`${ariaLabel} ใช้ปุ่มลูกศรซ้ายขวาเพื่อดูค่าแต่ละวัน`}
        onKeyDown={onKeyDown}
        onBlur={() => updateHover(null)}
      >
        {width > 0 && visible.length >= 2 ? (
          <>
            <svg
              ref={svgRef}
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              onPointerMove={onPointerMove}
              onPointerLeave={() => updateHover(null)}
              className={cn(
                "block overflow-visible",
                fill && "absolute top-0 left-0",
              )}
              role="img"
              aria-label={ariaLabel}
            >
              {ticks.map((tick, index) => (
                <g key={index}>
                  <line
                    x1={PADDING.left}
                    x2={PADDING.left + plotWidth}
                    y1={yFor(tick)}
                    y2={yFor(tick)}
                    stroke="var(--border)"
                    strokeWidth="1"
                  />
                  <text
                    x={PADDING.left + plotWidth + 8}
                    y={yFor(tick) + 4}
                    className="num fill-muted-foreground text-xs"
                  >
                    {formatAxis(tick)}
                  </text>
                </g>
              ))}

              {band ? (
                <rect
                  x={PADDING.left}
                  width={plotWidth}
                  y={yFor(band.high)}
                  height={Math.max(yFor(band.low) - yFor(band.high), 2)}
                  fill={band.color}
                  fillOpacity="0.14"
                />
              ) : null}

              {levels.map((level) => (
                <g key={level.id}>
                  <line
                    x1={PADDING.left}
                    x2={PADDING.left + plotWidth}
                    y1={yFor(level.value)}
                    y2={yFor(level.value)}
                    stroke={level.color}
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    strokeOpacity="0.8"
                  />
                  <text
                    x={PADDING.left + 4}
                    y={yFor(level.value) - 6}
                    fill={level.color}
                    className="num text-xs"
                  >
                    {level.label}
                  </text>
                </g>
              ))}

              <path d={areaPath} fill={lineColor} fillOpacity="0.08" />

              {visibleSeries.map((item) => (
                <path
                  key={item.id}
                  d={seriesPath(item.values)}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="1.5"
                  strokeDasharray={item.dashed ? "2 4" : undefined}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              <path
                key={`${range?.id}-${visible.length}`}
                d={linePath}
                fill="none"
                stroke={lineColor}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                strokeDasharray={1}
                style={{
                  animation: "draw 900ms var(--ease-base) both",
                  ["--draw-length" as string]: 1,
                }}
              />

              {xLabels.map((index, position) => (
                <text
                  key={index}
                  x={xFor(index)}
                  y={height - 6}
                  textAnchor={
                    position === 0
                      ? "start"
                      : position === xLabels.length - 1
                        ? "end"
                        : "middle"
                  }
                  className="fill-muted-foreground text-xs"
                >
                  {formatDate(visible[index].date)}
                </text>
              ))}

              {hovered ? (
                <g pointerEvents="none">
                  <line
                    x1={hoveredX}
                    x2={hoveredX}
                    y1={PADDING.top}
                    y2={PADDING.top + plotHeight}
                    stroke="var(--muted-foreground)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={hoveredX}
                    cy={yFor(hovered.value)}
                    r="4"
                    fill={lineColor}
                    stroke="var(--background)"
                    strokeWidth="2"
                  />
                </g>
              ) : null}
            </svg>

            {hovered && first ? (
              <div
                className="pointer-events-none absolute top-0 z-10 rounded-lg border border-border bg-popover px-3 py-2"
                style={{ left: tooltipLeft, width: tooltipWidth }}
                role="status"
              >
                <p className="caption-5 text-muted-foreground">
                  {formatDate(hovered.date)}
                </p>
                <p className="num body-4 mt-1">{formatValue(hovered.value)}</p>
                {first.value > 0 ? (
                  <p
                    className={cn(
                      "num caption-5 mt-1",
                      hovered.value >= first.value
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {hovered.value >= first.value ? "+" : "−"}
                    {Math.abs(
                      ((hovered.value - first.value) / first.value) * 100,
                    ).toFixed(2)}
                    % จากต้นช่วง
                  </p>
                ) : null}
              </div>
            ) : null}
          </>
        ) : width > 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-border">
            <p className="body-6 text-muted-foreground">
              ยังมีประวัติราคาไม่พอสำหรับกราฟ
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
