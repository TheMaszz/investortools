"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CaretDown,
  CaretUp,
  CaretUpDown,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { Delta } from "@/components/common/delta";
import { SignalBadge } from "@/components/common/signal-badge";
import { Sparkline } from "@/components/common/sparkline";
import { DeleteHoldingButton } from "./delete-holding-button";
import { EditHoldingButton } from "./holding-form-sheet";
import type { ScoringConfig } from "@/config/scoring";
import { positionWeightCap } from "@/lib/scoring/score";
import {
  formatNumber,
  formatPct,
  formatThb,
  formatUsd,
  formatWeight,
  toneForNumber,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Position } from "@/lib/domain/types";

type SortKey = "symbol" | "price" | "value" | "weight" | "pnl";
type Filter = "all" | "act" | "hold";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "ทั้งหมด" },
  { id: "act", label: "ต้องตัดสินใจ" },
  { id: "hold", label: "ถือต่อ" },
];

function sortValue(position: Position, key: SortKey): number | string {
  switch (key) {
    case "symbol":
      return position.symbol;
    case "price":
      return position.quote?.changePct ?? 0;
    case "value":
      return position.marketValue;
    case "weight":
      return position.weight;
    case "pnl":
      return position.pnlPct;
  }
}

function WeightBar({ weight, cap, scale }: { weight: number; cap: number; scale: number }) {
  const over = weight > cap;
  return (
    <div className="flex items-center gap-3">
      <div
        className="relative h-1 w-16 shrink-0 rounded-full bg-surface-raised"
        role="img"
        aria-label={`น้ำหนัก ${formatWeight(weight)} เพดาน ${formatWeight(cap)}`}
      >
        <div
          className={cn("h-full rounded-full", over ? "bg-caution" : "bg-foreground")}
          style={{ width: `${Math.min(100, (weight / scale) * 100)}%` }}
        />
        <span
          className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-muted-foreground"
          style={{ left: `${(cap / scale) * 100}%` }}
          aria-hidden
        />
      </div>
      <span className={cn("num body-6", over ? "text-caution" : "text-muted-foreground")}>
        {formatWeight(weight)}
      </span>
    </div>
  );
}

function SortHeader({
  label,
  sortKey,
  active,
  direction,
  onSort,
  align = "left",
  className,
}: {
  label: string;
  sortKey: SortKey;
  active: boolean;
  direction: "asc" | "desc";
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const Icon = !active ? CaretUpDown : direction === "asc" ? CaretUp : CaretDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
      className={cn(
        "px-4 py-3 font-normal",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "caption-4 inline-flex items-center gap-1 rounded-md transition-colors duration-300 ease-base hover:text-foreground focus-ring",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        <Icon size={12} aria-hidden />
      </button>
    </th>
  );
}

export function HoldingsTable({
  positions,
  history,
  thbRate,
  scoring,
}: {
  positions: Position[];
  history: Record<string, number[]>;
  thbRate: number | null;
  scoring: ScoringConfig;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>({
    key: "value",
    direction: "desc",
  });

  const scale = Math.max(
    scoring.risk.maxPositionWeight * 2,
    ...positions.map((position) =>
      Math.max(position.weight, positionWeightCap(position.assetType, scoring) * 1.3),
    ),
  );

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = positions.filter((position) => {
      if (
        needle &&
        !position.symbol.toLowerCase().includes(needle) &&
        !(position.sector ?? "").toLowerCase().includes(needle)
      ) {
        return false;
      }
      const action = position.signal?.action;
      if (filter === "act") return action != null && action !== "hold";
      if (filter === "hold") return action === "hold";
      return true;
    });

    const direction = sort.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (typeof left === "string" && typeof right === "string") {
        return left.localeCompare(right) * direction;
      }
      return ((left as number) - (right as number)) * direction;
    });
  }, [positions, query, filter, sort]);

  function toggleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "symbol" ? "asc" : "desc" },
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <MagnifyingGlass
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ค้นหาสัญลักษณ์หรือกลุ่มธุรกิจ"
            aria-label="ค้นหาในพอร์ต"
            className="w-full rounded-lg border border-input bg-background py-2 pr-3 pl-10 text-base text-foreground transition-colors duration-300 ease-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </div>

        <div
          role="group"
          aria-label="กรองตามสัญญาณ"
          className="inline-flex w-fit gap-1 rounded-lg border border-border bg-background p-1"
        >
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                "caption-3 rounded-md px-3 py-1 transition-colors duration-300 ease-base focus-ring",
                filter === item.id
                  ? "bg-surface-raised text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="title-3">ไม่พบรายการที่ตรงกับตัวกรอง</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
            className="button-sm mt-3 rounded-md text-muted-foreground underline underline-offset-4 hover:text-foreground focus-ring"
          >
            ล้างตัวกรอง
          </button>
        </div>
      ) : (
        <>
          {/* Wide screens: sortable table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full">
              <caption className="sr-only">รายการหุ้นที่ถือ เรียงตามคอลัมน์ที่เลือก</caption>
              <thead>
                <tr className="border-b border-border">
                  <SortHeader
                    label="หุ้น"
                    sortKey="symbol"
                    active={sort.key === "symbol"}
                    direction={sort.direction}
                    onSort={toggleSort}
                    className="pl-6"
                  />
                  <SortHeader
                    label="ราคา"
                    sortKey="price"
                    active={sort.key === "price"}
                    direction={sort.direction}
                    onSort={toggleSort}
                    align="right"
                  />
                  <th scope="col" className="caption-4 hidden px-4 py-3 text-left font-normal text-muted-foreground xl:table-cell">
                    30 วัน
                  </th>
                  <SortHeader
                    label="มูลค่า"
                    sortKey="value"
                    active={sort.key === "value"}
                    direction={sort.direction}
                    onSort={toggleSort}
                    align="right"
                  />
                  <SortHeader
                    label="น้ำหนัก"
                    sortKey="weight"
                    active={sort.key === "weight"}
                    direction={sort.direction}
                    onSort={toggleSort}
                    className="hidden lg:table-cell"
                  />
                  <SortHeader
                    label="กำไร/ขาดทุน"
                    sortKey="pnl"
                    active={sort.key === "pnl"}
                    direction={sort.direction}
                    onSort={toggleSort}
                    align="right"
                  />
                  <th scope="col" className="caption-4 px-4 py-3 text-left font-normal text-muted-foreground">
                    สัญญาณ
                  </th>
                  <th scope="col" className="w-24 py-3 pr-6">
                    <span className="sr-only">จัดการ</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((position) => {
                  const closes = history[position.symbol] ?? [];
                  return (
                    <tr
                      key={position.id}
                      className="group border-b border-border transition-colors duration-300 ease-base last:border-0 hover:bg-surface/50"
                    >
                      <td className="py-4 pr-4 pl-6">
                        <Link
                          href={`/tickers/${position.symbol}`}
                          className="flex flex-col rounded-md focus-ring"
                        >
                          <span className="num title-3 group-hover:underline group-hover:underline-offset-4">
                            {position.symbol}
                          </span>
                          <span className="caption-5 text-muted-foreground">
                            {position.sector ?? "ไม่ระบุกลุ่ม"}
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="num body-5">
                          {formatUsd(position.quote?.price ?? position.avgCost)}
                        </div>
                        {position.quote ? (
                          <Delta
                            value={position.quote.changePct}
                            className="caption-5 justify-end"
                          />
                        ) : (
                          <span className="caption-5 text-muted-foreground">ไม่มีราคา</span>
                        )}
                      </td>
                      <td className="hidden w-32 px-4 py-4 xl:table-cell">
                        <Sparkline
                          points={closes}
                          label={`ราคา ${position.symbol} ย้อนหลัง 30 วัน`}
                          className="w-24"
                        />
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="num body-5">{formatUsd(position.marketValue)}</div>
                        {thbRate ? (
                          <div className="num caption-5 text-muted-foreground">
                            {formatThb(position.marketValue, thbRate)}
                          </div>
                        ) : null}
                        <div className="num caption-5 text-muted-foreground">
                          {formatNumber(position.shares, position.shares % 1 === 0 ? 0 : 2)} หุ้น ·
                          ทุน {formatUsd(position.avgCost)}
                        </div>
                      </td>
                      <td className="hidden px-4 py-4 lg:table-cell">
                        <WeightBar
                          weight={position.weight}
                          cap={positionWeightCap(position.assetType, scoring)}
                          scale={scale}
                        />
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className={cn("num body-5", toneForNumber(position.pnl))}>
                          {formatUsd(position.pnl, { signed: true })}
                        </div>
                        {thbRate ? (
                          <div className={cn("num caption-5", toneForNumber(position.pnl))}>
                            {formatThb(position.pnl, thbRate, { signed: true })}
                          </div>
                        ) : null}
                        <div className={cn("num caption-5", toneForNumber(position.pnl))}>
                          {formatPct(position.pnlPct)}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {position.signal ? (
                          <SignalBadge action={position.signal.action} />
                        ) : (
                          <span className="caption-5 text-muted-foreground">ยังไม่มี</span>
                        )}
                      </td>
                      <td className="py-4 pr-6">
                        <div className="flex items-center justify-end gap-1">
                          <EditHoldingButton holding={position} />
                          <DeleteHoldingButton id={position.id} symbol={position.symbol} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Phones: one card per position, no sideways scrolling */}
          <ul className="divide-y divide-border md:hidden">
            {rows.map((position) => (
              <li key={position.id} className="px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/tickers/${position.symbol}`}
                    className="flex min-w-0 flex-col rounded-md focus-ring"
                  >
                    <span className="num title-3">{position.symbol}</span>
                    <span className="caption-5 truncate text-muted-foreground">
                      {position.sector ?? "ไม่ระบุกลุ่ม"}
                    </span>
                  </Link>
                  <div className="flex items-center gap-1">
                    {position.signal ? <SignalBadge action={position.signal.action} /> : null}
                    <EditHoldingButton holding={position} />
                    <DeleteHoldingButton id={position.id} symbol={position.symbol} />
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-3">
                  <div>
                    <dt className="caption-5 text-muted-foreground">ราคา</dt>
                    <dd className="num body-5">
                      {formatUsd(position.quote?.price ?? position.avgCost)}
                    </dd>
                    {position.quote ? (
                      <Delta value={position.quote.changePct} className="caption-5" />
                    ) : null}
                  </div>
                  <div>
                    <dt className="caption-5 text-muted-foreground">มูลค่า</dt>
                    <dd className="num body-5">{formatUsd(position.marketValue, { compact: true })}</dd>
                    {thbRate ? (
                      <dd className="num caption-5 text-muted-foreground">
                        {formatThb(position.marketValue, thbRate, { compact: true })}
                      </dd>
                    ) : null}
                    <dd className="num caption-5 text-muted-foreground">
                      {formatWeight(position.weight)}
                    </dd>
                  </div>
                  <div>
                    <dt className="caption-5 text-muted-foreground">กำไร/ขาดทุน</dt>
                    <dd className={cn("num body-5", toneForNumber(position.pnl))}>
                      {formatUsd(position.pnl, { signed: true, compact: true })}
                    </dd>
                    {thbRate ? (
                      <dd className={cn("num caption-5", toneForNumber(position.pnl))}>
                        {formatThb(position.pnl, thbRate, { signed: true, compact: true })}
                      </dd>
                    ) : null}
                    <dd className={cn("num caption-5", toneForNumber(position.pnl))}>
                      {formatPct(position.pnlPct)}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
