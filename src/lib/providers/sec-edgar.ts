import { z } from "zod";
import { getDataSettings } from "@/lib/settings/app-config";
import { ProviderNotConfiguredError, ProviderRequestError } from "./finnhub";

const DATA_URL = "https://data.sec.gov";
const WWW_URL = "https://www.sec.gov";

/**
 * SEC กำหนดให้ระบุ User-Agent ที่ติดต่อได้จริง และจำกัด 10 request ต่อวินาที
 * ตั้ง SEC_USER_AGENT="Your Name your@email.com" ใน .env
 * เอกสาร: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
 */
function userAgent() {
  const value = getDataSettings().secUserAgent;
  if (!value) throw new ProviderNotConfiguredError("SEC EDGAR (SEC_USER_AGENT)");
  return value;
}

function padCik(cik: string | number) {
  return String(cik).replace(/^CIK/i, "").padStart(10, "0");
}

async function request(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      "user-agent": userAgent(),
      accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new ProviderRequestError("SEC EDGAR", response.status, await response.text());
  }
  return response.json();
}

/* ---------- ticker -> CIK ---------- */

const tickerFileSchema = z.record(
  z.string(),
  z.object({ cik_str: z.number(), ticker: z.string(), title: z.string() }),
);

export interface SecCompany {
  cik: string;
  name: string;
}

/** SEC เขียน share class ด้วยขีด (BRK-B) แอปเก็บเป็นจุด (BRK.B) จึงแปลงตอนค้นหา */
export function toSecTicker(symbol: string) {
  return symbol.trim().toUpperCase().replace(/\./g, "-");
}

export function parseTickerFile(raw: unknown): Map<string, SecCompany> {
  const parsed = tickerFileSchema.parse(raw);
  const map = new Map<string, SecCompany>();
  for (const entry of Object.values(parsed)) {
    map.set(entry.ticker.toUpperCase(), { cik: padCik(entry.cik_str), name: entry.title });
  }
  return map;
}

/** ไฟล์นี้ไม่มี ETF/กองทุน (เช่น VOO) จึงไม่มีงบให้ดึง */
export async function fetchTickerMap(): Promise<Map<string, SecCompany>> {
  return parseTickerFile(await request(`${WWW_URL}/files/company_tickers.json`));
}

/* ---------- submissions (รูปแบบ columnar ตามเอกสาร) ---------- */

const submissionsSchema = z.object({
  cik: z.string(),
  name: z.string(),
  tickers: z.array(z.string()).default([]),
  filings: z.object({
    recent: z.object({
      accessionNumber: z.array(z.string()),
      filingDate: z.array(z.string()),
      reportDate: z.array(z.string()),
      form: z.array(z.string()),
      primaryDocument: z.array(z.string()),
      primaryDocDescription: z.array(z.string()),
    }),
  }),
});

export interface SecFiling {
  accessionNumber: string;
  filingDate: string;
  reportDate: string;
  form: string;
  primaryDocument: string;
  primaryDocDescription: string;
}

export interface SecSubmissions {
  cik: string;
  name: string;
  tickers: string[];
  filings: { recent: SecFiling[] };
}

export function parseSubmissions(raw: unknown): SecSubmissions {
  const parsed = submissionsSchema.parse(raw);
  const recent = parsed.filings.recent;
  const filings: SecFiling[] = recent.accessionNumber.map((accessionNumber, index) => ({
    accessionNumber,
    filingDate: recent.filingDate[index] ?? "",
    reportDate: recent.reportDate[index] ?? "",
    form: recent.form[index] ?? "",
    primaryDocument: recent.primaryDocument[index] ?? "",
    primaryDocDescription: recent.primaryDocDescription[index] ?? "",
  }));
  return { cik: parsed.cik, name: parsed.name, tickers: parsed.tickers, filings: { recent: filings } };
}

export async function fetchSubmissions(cik: string): Promise<SecSubmissions> {
  return parseSubmissions(await request(`${DATA_URL}/submissions/CIK${padCik(cik)}.json`));
}

export async function fetchRecentFilings(cik: string, forms: string[] = ["10-K", "10-Q", "8-K"]) {
  const submissions = await fetchSubmissions(cik);
  return submissions.filings.recent.filter((filing) => forms.includes(filing.form));
}

export function filingUrl(cik: string, accessionNumber: string, document: string) {
  const accession = accessionNumber.replace(/-/g, "");
  return `${WWW_URL}/Archives/edgar/data/${cik.replace(/^0+/, "")}/${accession}/${document}`;
}

/** หน้า index ของ filing (ไม่ต้องรู้ชื่อเอกสารหลัก) ใช้เป็นลิงก์ที่มาของตัวเลข */
export function filingIndexUrl(cik: string, accessionNumber: string) {
  const accession = accessionNumber.replace(/-/g, "");
  return `${WWW_URL}/Archives/edgar/data/${cik.replace(/^0+/, "")}/${accession}/${accessionNumber}-index.htm`;
}

/* ---------- companyfacts ---------- */

const companyFactsSchema = z.object({
  cik: z.number(),
  entityName: z.string(),
  facts: z.record(
    z.string(),
    z.record(z.string(), z.object({ units: z.record(z.string(), z.array(z.unknown())) })),
  ),
});

export type CompanyFacts = z.infer<typeof companyFactsSchema>;

export function parseCompanyFacts(raw: unknown): CompanyFacts {
  return companyFactsSchema.parse(raw);
}

export async function fetchCompanyFacts(cik: string): Promise<CompanyFacts> {
  return parseCompanyFacts(await request(`${DATA_URL}/api/xbrl/companyfacts/CIK${padCik(cik)}.json`));
}

/** หน่วงระหว่างคำขอให้ไม่เกิน 10 ครั้งต่อวินาทีตามข้อกำหนดของ SEC */
export function secThrottle(ms = 150) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
