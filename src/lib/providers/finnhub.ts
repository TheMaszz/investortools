import { z } from "zod";
import { getDataSettings } from "@/lib/settings/app-config";

const BASE_URL = "https://finnhub.io/api/v1";

export class ProviderNotConfiguredError extends Error {
  constructor(provider: string) {
    super(`ยังไม่ได้ตั้งค่า ${provider} API key`);
    this.name = "ProviderNotConfiguredError";
  }
}

export class ProviderRequestError extends Error {
  constructor(provider: string, status: number, detail: string) {
    super(`${provider} ตอบกลับ ${status}: ${detail.slice(0, 300)}`);
    this.name = "ProviderRequestError";
  }
}

function apiKey() {
  const key = getDataSettings().finnhubApiKey;
  if (!key) throw new ProviderNotConfiguredError("Finnhub");
  return key;
}

async function request<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("token", apiKey());

  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    throw new ProviderRequestError("Finnhub", response.status, await response.text());
  }
  return (await response.json()) as T;
}

export const finnhubQuoteSchema = z.object({
  c: z.number(),
  d: z.number().nullable().optional(),
  dp: z.number().nullable().optional(),
  h: z.number(),
  l: z.number(),
  o: z.number(),
  pc: z.number(),
  t: z.number(),
});

export interface FinnhubQuote {
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  open: number;
  previousClose: number;
  timestamp: number;
}

export async function fetchQuote(symbol: string): Promise<FinnhubQuote> {
  const data = finnhubQuoteSchema.parse(await request("/quote", { symbol }));
  return {
    price: data.c,
    change: data.d ?? data.c - data.pc,
    changePct: data.dp ?? (data.pc > 0 ? ((data.c - data.pc) / data.pc) * 100 : 0),
    high: data.h,
    low: data.l,
    open: data.o,
    previousClose: data.pc,
    timestamp: data.t,
  };
}

export interface FinnhubNewsItem {
  category: string;
  datetime: number;
  headline: string;
  id: number;
  image: string;
  related: string;
  source: string;
  summary: string;
  url: string;
}

export async function fetchCompanyNews(
  symbol: string,
  fromDate: string,
  toDate: string,
): Promise<FinnhubNewsItem[]> {
  return request<FinnhubNewsItem[]>("/company-news", {
    symbol,
    from: fromDate,
    to: toDate,
  });
}

export interface FinnhubEarningsEvent {
  date: string;
  epsActual: number | null;
  epsEstimate: number | null;
  hour: string;
  quarter: number;
  revenueActual: number | null;
  revenueEstimate: number | null;
  symbol: string;
  year: number;
}

export async function fetchEarningsCalendar(
  fromDate: string,
  toDate: string,
  symbol?: string,
): Promise<FinnhubEarningsEvent[]> {
  const data = await request<{ earningsCalendar: FinnhubEarningsEvent[] }>(
    "/calendar/earnings",
    { from: fromDate, to: toDate, ...(symbol ? { symbol } : {}) },
  );
  return data.earningsCalendar ?? [];
}

export async function fetchBasicFinancials(symbol: string, metric = "all") {
  return request<{ metric: Record<string, number | null>; metricType: string; symbol: string }>(
    "/stock/metric",
    { symbol, metric },
  );
}
