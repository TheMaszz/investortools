import { getDb } from "@/lib/db/client";
import { getAppConfig, type AppConfig } from "@/lib/settings/app-config";
import type {
  ConnectionCheck,
  ConnectionGroup,
  ConnectionReport,
  ConnectionStatus,
} from "@/lib/settings/connection-types";

const TIMEOUT_MS = 12_000;

type CheckResult = { status: ConnectionStatus; detail: string };
type Check = (config: AppConfig) => Promise<CheckResult>;

function missing(detail: string): CheckResult {
  return { status: "missing", detail };
}

function ok(detail: string): CheckResult {
  return { status: "ok", detail };
}

function failed(detail: string): CheckResult {
  return { status: "error", detail };
}

/** ตัด key ออกจากข้อความ error เผื่อผู้ให้บริการ echoes กลับมา */
function sanitize(text: string, secrets: (string | null | undefined)[] = []) {
  let value = text.replace(/\s+/g, " ").trim();
  for (const secret of secrets) {
    if (secret && secret.length >= 4) value = value.split(secret).join("***");
  }
  return value.slice(0, 160);
}

function describeError(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "หมดเวลารอคำตอบ (timeout)";
  }
  if (error instanceof TypeError) return "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้";
  return error instanceof Error ? error.message : "เกิดข้อผิดพลาด";
}

async function errorDetail(
  name: string,
  response: Response,
  secrets: (string | null | undefined)[] = [],
) {
  const body = sanitize(await response.text().catch(() => ""), secrets);
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    return failed(`${name} ปฏิเสธคีย์หรือสิทธิ์ (${response.status})`);
  }
  if (response.status === 429) {
    return failed(`${name} ถูกจำกัดจำนวนคำขอ (429) ลองใหม่อีกครั้ง`);
  }
  return failed(
    `${name} ตอบกลับ ${response.status}${body ? `: ${body}` : ""}`,
  );
}

function jsonHeaders(extra: Record<string, string> = {}) {
  return { accept: "application/json", ...extra };
}

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/* ---------- checks ---------- */

async function checkDatabase(): Promise<CheckResult> {
  getDb().prepare("SELECT 1").get();
  return ok("เชื่อมต่อฐานข้อมูล SQLite ได้");
}

async function checkGemini(config: AppConfig): Promise<CheckResult> {
  const key = config.ai.gemini.apiKey;
  if (!key) return missing("ยังไม่ได้ตั้งค่า Gemini API key");

  const url = new URL("https://generativelanguage.googleapis.com/v1beta/models");
  url.searchParams.set("pageSize", "1");
  const response = await fetch(url, {
    headers: jsonHeaders({ "x-goog-api-key": key }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return errorDetail("Gemini", response, [key]);

  const data = (await response.json()) as { models?: unknown[] };
  const count = data.models?.length ?? 0;
  return ok(`เชื่อมต่อแล้ว · ${config.ai.gemini.model}${count ? "" : " (ไม่พบรายการโมเดล)"}`);
}

async function checkGroq(config: AppConfig): Promise<CheckResult> {
  const key = config.ai.groq.apiKey;
  if (!key) return missing("ยังไม่ได้ตั้งค่า Groq API key");

  const response = await fetch("https://api.groq.com/openai/v1/models", {
    headers: jsonHeaders({ authorization: `Bearer ${key}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return errorDetail("Groq", response, [key]);

  const data = (await response.json()) as { data?: { id?: string }[] };
  const available = (data.data ?? []).some((model) => model.id === config.ai.groq.model);
  return ok(
    available
      ? `เชื่อมต่อแล้ว · ${config.ai.groq.model}`
      : `เชื่อมต่อแล้ว · ไม่พบโมเดล ${config.ai.groq.model} ในบัญชี`,
  );
}

async function checkOllama(config: AppConfig): Promise<CheckResult> {
  const host = config.ai.ollama.host.replace(/\/$/, "");
  if (!host) return missing("ยังไม่ได้ตั้งค่า Ollama host");

  let response: Response;
  try {
    response = await fetch(`${host}/api/tags`, {
      headers: jsonHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return failed(`เชื่อมต่อ ${host} ไม่ได้ · ตรวจว่า Ollama เปิดอยู่`);
  }
  if (!response.ok) return errorDetail("Ollama", response);

  const data = (await response.json()) as { models?: { name?: string }[] };
  const names = (data.models ?? []).map((model) => model.name ?? "");
  if (names.length === 0) return failed(`เชื่อมต่อ ${host} ได้ แต่ยังไม่มีโมเดลในเครื่อง`);

  const wanted = config.ai.ollama.model;
  const normalize = (name: string) => name.replace(/:latest$/, "");
  const found = names.some((name) => normalize(name) === normalize(wanted));
  return ok(
    found
      ? `เชื่อมต่อแล้ว · ${wanted}`
      : `เชื่อมต่อแล้ว · ไม่พบโมเดล ${wanted} · รัน ollama pull ${wanted}`,
  );
}

async function checkFinnhub(config: AppConfig): Promise<CheckResult> {
  const key = config.data.finnhubApiKey;
  if (!key) return missing("ยังไม่ได้ตั้งค่า Finnhub API key");

  const url = new URL("https://finnhub.io/api/v1/quote");
  url.searchParams.set("symbol", "AAPL");
  url.searchParams.set("token", key);

  const response = await fetch(url, {
    headers: jsonHeaders(),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return errorDetail("Finnhub", response, [key]);

  const data = (await response.json()) as { c?: number };
  if (typeof data.c !== "number") return failed("Finnhub ตอบกลับข้อมูลไม่ถูกต้อง");
  return ok(`เชื่อมต่อแล้ว · ราคาทดสอบ AAPL $${data.c.toFixed(2)}`);
}

async function checkTiingo(config: AppConfig): Promise<CheckResult> {
  const key = config.data.tiingoApiKey;
  if (!key) return missing("ยังไม่ได้ตั้งค่า Tiingo API key");

  const url = new URL("https://api.tiingo.com/tiingo/daily/AAPL/prices");
  url.searchParams.set("startDate", isoDaysAgo(10));
  url.searchParams.set("endDate", isoDaysAgo(0));
  url.searchParams.set("format", "json");

  const response = await fetch(url, {
    headers: jsonHeaders({ authorization: `Token ${key}` }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return errorDetail("Tiingo", response, [key]);

  const rows = (await response.json()) as unknown;
  const count = Array.isArray(rows) ? rows.length : 0;
  return ok(`เชื่อมต่อแล้ว · ดึงราคาย้อนหลังได้ ${count} แท่ง`);
}

async function checkSec(config: AppConfig): Promise<CheckResult> {
  const userAgent = config.data.secUserAgent;
  if (!userAgent) return missing("ยังไม่ได้ตั้งค่า SEC EDGAR User-Agent");

  const response = await fetch("https://www.sec.gov/files/company_tickers.json", {
    headers: {
      accept: "application/json",
      "user-agent": userAgent,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    if (response.status === 403) {
      return failed("SEC ปฏิเสธ User-Agent (403) · ต้องมีชื่อและอีเมลติดต่อได้");
    }
    return errorDetail("SEC EDGAR", response);
  }

  const data = (await response.json()) as Record<string, unknown>;
  return ok(`เชื่อมต่อแล้ว · เข้าถึงรายชื่อหุ้นได้ ${Object.keys(data).length.toLocaleString("en-US")} รายการ`);
}

function checkCronSecret(config: AppConfig): CheckResult {
  return config.cronSecret
    ? ok("ตั้งค่าแล้ว · ใช้ป้องกัน endpoint /api/cron/daily")
    : missing("ยังไม่ได้ตั้งค่า · endpoint cron จะปฏิเสธคำขอ");
}

/* ---------- orchestration ---------- */

const CHECKS: { id: string; label: string; group: ConnectionGroup; run: Check }[] = [
  { id: "gemini", label: "Gemini", group: "ai", run: checkGemini },
  { id: "groq", label: "Groq", group: "ai", run: checkGroq },
  { id: "ollama", label: "Ollama (ในเครื่อง)", group: "ai", run: checkOllama },
  { id: "finnhub", label: "Finnhub", group: "data", run: checkFinnhub },
  { id: "tiingo", label: "Tiingo", group: "data", run: checkTiingo },
  { id: "sec", label: "SEC EDGAR", group: "data", run: checkSec },
  { id: "database", label: "ฐานข้อมูล SQLite", group: "system", run: checkDatabase },
  { id: "cron", label: "Cron secret", group: "system", run: async (config) => checkCronSecret(config) },
];

async function runCheck(
  entry: (typeof CHECKS)[number],
  config: AppConfig,
): Promise<ConnectionCheck> {
  const started = Date.now();
  try {
    const result = await entry.run(config);
    return {
      id: entry.id,
      label: entry.label,
      group: entry.group,
      status: result.status,
      detail: result.detail,
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    return {
      id: entry.id,
      label: entry.label,
      group: entry.group,
      status: "error",
      detail: sanitize(describeError(error)),
      latencyMs: Date.now() - started,
    };
  }
}

/** ตรวจทุกบริการพร้อมกัน ฝั่ง server เท่านั้น (ค่า key ไม่ถูกส่งกลับ) */
export async function checkConnections(): Promise<ConnectionReport> {
  const config = getAppConfig();
  const results = await Promise.all(CHECKS.map((entry) => runCheck(entry, config)));
  return { checkedAt: new Date().toISOString(), results };
}
