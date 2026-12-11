import { z } from "zod";
import type { PriceBar } from "@/lib/domain/types";
import { getDataSettings } from "@/lib/settings/app-config";
import { ProviderNotConfiguredError, ProviderRequestError } from "./finnhub";
import {
  PriceAuthError,
  PriceNotFoundError,
  PriceRateLimitError,
  type DailyBarsResult,
  type PriceProvider,
} from "./price-provider";

/**
 * Tiingo End-of-Day: GET /tiingo/daily/<ticker>/prices?startDate=&endDate=
 * เอกสาร: https://www.tiingo.com/documentation/end-of-day
 * ส่ง token ทาง header "Authorization: Token <key>" เพื่อไม่ให้ key ติดไปใน URL/log
 */
const BASE_URL = "https://api.tiingo.com";
const SOURCE_ID = "tiingo";

function apiKey() {
  const key = getDataSettings().tiingoApiKey;
  if (!key) throw new ProviderNotConfiguredError("Tiingo");
  return key;
}

/** Tiingo ไม่ใช้จุดใน symbol ใช้ขีดแทน เช่น BRK.B -> BRK-B */
export function toTiingoSymbol(symbol: string) {
  return symbol.trim().toUpperCase().replace(/\./g, "-");
}

const optionalNumber = z.number().nullish();

export const tiingoBarSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/, "รูปแบบวันที่ไม่ถูกต้อง"),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number(),
  adjOpen: z.number(),
  adjHigh: z.number(),
  adjLow: z.number(),
  adjClose: z.number(),
  adjVolume: optionalNumber,
  divCash: optionalNumber,
  splitFactor: optionalNumber,
});

export const tiingoBarsSchema = z.array(tiingoBarSchema);

export type TiingoBar = z.infer<typeof tiingoBarSchema>;

function isValidPrice(value: number) {
  return Number.isFinite(value) && value > 0;
}

/** แปลงแถวจาก Tiingo เป็น PriceBar โดยตัดแถวที่ราคาไม่สมเหตุสมผลและนับจำนวนที่ตัด */
export function mapTiingoBars(symbol: string, rows: TiingoBar[]): DailyBarsResult {
  const byDate = new Map<string, PriceBar>();
  let rejected = 0;

  for (const row of rows) {
    const prices = [
      row.open,
      row.high,
      row.low,
      row.close,
      row.adjOpen,
      row.adjHigh,
      row.adjLow,
      row.adjClose,
    ];
    const valid =
      prices.every(isValidPrice) &&
      row.high >= row.low &&
      row.adjHigh >= row.adjLow &&
      Number.isFinite(row.volume) &&
      row.volume >= 0;

    if (!valid) {
      rejected += 1;
      continue;
    }

    const date = row.date.slice(0, 10);
    byDate.set(date, {
      symbol: symbol.toUpperCase(),
      date,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      adjOpen: row.adjOpen,
      adjHigh: row.adjHigh,
      adjLow: row.adjLow,
      adjClose: row.adjClose,
      volume: row.volume,
      source: SOURCE_ID,
    });
  }

  const bars = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { bars, rejected };
}

export async function fetchTiingoDailyBars(
  symbol: string,
  from: string,
  to?: string,
): Promise<DailyBarsResult> {
  const key = apiKey();
  const tiingoSymbol = toTiingoSymbol(symbol);

  const url = new URL(`${BASE_URL}/tiingo/daily/${encodeURIComponent(tiingoSymbol)}/prices`);
  url.searchParams.set("startDate", from);
  if (to) url.searchParams.set("endDate", to);
  url.searchParams.set("format", "json");

  const response = await fetch(url, {
    headers: { Authorization: `Token ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });

  if (response.status === 404) throw new PriceNotFoundError("Tiingo", tiingoSymbol);
  if (response.status === 429) {
    throw new PriceRateLimitError("Tiingo", await response.text().catch(() => ""));
  }
  if (response.status === 401 || response.status === 403) {
    throw new PriceAuthError("Tiingo", response.status);
  }
  if (!response.ok) {
    throw new ProviderRequestError("Tiingo", response.status, await response.text());
  }

  const rows = tiingoBarsSchema.parse(await response.json());
  return mapTiingoBars(symbol, rows);
}

export const tiingoProvider: PriceProvider = {
  id: SOURCE_ID,
  label: "Tiingo",
  isConfigured: () => Boolean(getDataSettings().tiingoApiKey),
  requestDelayMs: 1_500,
  fetchDailyBars: fetchTiingoDailyBars,
};
