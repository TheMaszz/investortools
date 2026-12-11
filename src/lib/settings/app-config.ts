import { listSettings } from "@/lib/db/repositories/settings";
import { getDatabasePath } from "@/lib/db/client";
import {
  DEFAULT_SCORING_CONFIG,
  PORTFOLIO_GUARD,
  PRICE_RULES,
  type ScoringConfig,
} from "@/config/scoring";
import { SETTING_KEYS as K } from "@/config/settings-keys";
import { AI_PROVIDERS, type AiProviderId } from "@/lib/env";
import type { LayerScores } from "@/lib/domain/types";

export interface AiSettings {
  provider: AiProviderId;
  fallback: AiProviderId;
  gemini: { apiKey: string | null; model: string; thinkingBudget: number };
  ollama: { host: string; model: string };
  groq: { apiKey: string | null; model: string };
  newsPerSymbol: number;
  maxCallsPerRun: number;
}

export interface DataSettings {
  finnhubApiKey: string | null;
  tiingoApiKey: string | null;
  secUserAgent: string | null;
}

export interface AppConfig {
  databasePath: string;
  demoData: boolean;
  cronSecret: string | null;
  ai: AiSettings;
  data: DataSettings;
  scoring: ScoringConfig;
}

const AI_DEFAULTS = {
  provider: "gemini" as AiProviderId,
  fallback: "ollama" as AiProviderId,
  geminiModel: "gemini-flash-lite-latest",
  geminiThinkingBudget: 0,
  ollamaHost: "http://127.0.0.1:11434",
  ollamaModel: "qwen3:4b",
  groqModel: "llama-3.3-70b-versatile",
  newsPerSymbol: 2,
  maxCallsPerRun: 20,
};

function text(
  stored: Record<string, string>,
  key: string,
  envValue: string | undefined,
  fallback: string,
): string {
  const fromDb = stored[key]?.trim();
  if (fromDb) return fromDb;
  const fromEnv = envValue?.trim();
  if (fromEnv) return fromEnv;
  return fallback;
}

function optionalText(
  stored: Record<string, string>,
  key: string,
  envValue: string | undefined,
): string | null {
  const value = text(stored, key, envValue, "");
  return value || null;
}

function number(
  stored: Record<string, string>,
  key: string,
  fallback: number,
  options: { min?: number; max?: number; integer?: boolean } = {},
) {
  const raw = stored[key]?.trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  let value = options.integer ? Math.round(parsed) : parsed;
  if (options.min != null) value = Math.max(options.min, value);
  if (options.max != null) value = Math.min(options.max, value);
  return value;
}

function provider(stored: Record<string, string>, key: string, envValue: string | undefined, fallback: AiProviderId) {
  const value = text(stored, key, envValue, fallback).toLowerCase();
  return AI_PROVIDERS.includes(value as AiProviderId) ? (value as AiProviderId) : fallback;
}

function positiveFraction(stored: Record<string, string>, key: string, fallback: number) {
  const value = number(stored, key, fallback, { min: 0, max: 1 });
  return value;
}

function buildScoringConfig(stored: Record<string, string>): ScoringConfig {
  const defaults = DEFAULT_SCORING_CONFIG;
  const weights: LayerScores = {
    fundamentals: number(stored, K.weightFundamentals, defaults.weights.fundamentals, { min: 0, max: 1 }),
    valuation: number(stored, K.weightValuation, defaults.weights.valuation, { min: 0, max: 1 }),
    news: number(stored, K.weightNews, defaults.weights.news, { min: 0, max: 1 }),
    technical: number(stored, K.weightTechnical, defaults.weights.technical, { min: 0, max: 1 }),
  };
  const weightTotal = weights.fundamentals + weights.valuation + weights.news + weights.technical;

  const maxPositionWeight = positiveFraction(
    stored,
    K.maxPositionWeight,
    defaults.risk.maxPositionWeight,
  );

  const thresholds = {
    buy: number(stored, K.thresholdBuy, defaults.thresholds.buy, { min: 0, max: 100, integer: true }),
    hold: number(stored, K.thresholdHold, defaults.thresholds.hold, { min: 0, max: 100, integer: true }),
    trim: number(stored, K.thresholdTrim, defaults.thresholds.trim, { min: 0, max: 100, integer: true }),
  };

  return {
    weights: weightTotal > 0 ? weights : defaults.weights,
    // ETF ใช้เฉพาะข่าวกับเทคนิคตามสัดส่วนของน้ำหนักหลัก
    etfWeights: {
      fundamentals: 0,
      valuation: 0,
      news: weightTotal > 0 ? weights.news : defaults.weights.news,
      technical: weightTotal > 0 ? weights.technical : defaults.weights.technical,
    },
    thresholds,
    minSignalCoverage: defaults.minSignalCoverage,
    risk: {
      maxPositionWeight,
      maxSectorWeight: positiveFraction(stored, K.maxSectorWeight, defaults.risk.maxSectorWeight),
      caps: {
        stock: maxPositionWeight,
        etf: positiveFraction(stored, K.etfCap, defaults.risk.caps.etf),
        etf_sector: positiveFraction(stored, K.etfSectorCap, defaults.risk.caps.etf_sector),
      },
      guard: PORTFOLIO_GUARD,
    },
    priceRules: {
      ...PRICE_RULES,
      atrStopMultiple: number(stored, K.atrStopMultiple, PRICE_RULES.atrStopMultiple, {
        min: 0.1,
        max: 20,
      }),
      atrTargetMultiple: number(stored, K.atrTargetMultiple, PRICE_RULES.atrTargetMultiple, {
        min: 0.1,
        max: 20,
      }),
    },
  };
}

/**
 * อ่านค่าที่ผู้ใช้ตั้งไว้ใน SQLite แล้ว fallback ไปที่ .env และค่าเริ่มต้นในโค้ด
 * ใช้เฉพาะฝั่ง server เท่านั้น (แตะฐานข้อมูล)
 */
export function getAppConfig(): AppConfig {
  const stored = listSettings();
  const mode = stored[K.dataMode]?.trim().toLowerCase();
  const demoData = mode ? mode === "demo" : process.env.DEMO_DATA === "true";

  return {
    databasePath: getDatabasePath(),
    demoData,
    cronSecret: optionalText(stored, K.cronSecret, process.env.CRON_SECRET),
    ai: {
      provider: provider(stored, K.aiProvider, process.env.AI_PROVIDER, AI_DEFAULTS.provider),
      fallback: provider(
        stored,
        K.aiFallbackProvider,
        process.env.AI_FALLBACK_PROVIDER,
        AI_DEFAULTS.fallback,
      ),
      gemini: {
        apiKey: optionalText(stored, K.geminiApiKey, process.env.GEMINI_API_KEY),
        model: text(stored, K.geminiModel, process.env.GEMINI_MODEL, AI_DEFAULTS.geminiModel),
        thinkingBudget: number(
          stored,
          K.geminiThinkingBudget,
          AI_DEFAULTS.geminiThinkingBudget,
          { min: 0, integer: true },
        ),
      },
      ollama: {
        host: text(stored, K.ollamaHost, process.env.OLLAMA_HOST, AI_DEFAULTS.ollamaHost),
        model: text(stored, K.ollamaModel, process.env.OLLAMA_MODEL, AI_DEFAULTS.ollamaModel),
      },
      groq: {
        apiKey: optionalText(stored, K.groqApiKey, process.env.GROQ_API_KEY),
        model: text(stored, K.groqModel, process.env.GROQ_MODEL, AI_DEFAULTS.groqModel),
      },
      newsPerSymbol: number(stored, K.newsPerSymbol, AI_DEFAULTS.newsPerSymbol, {
        min: 0,
        max: 5,
        integer: true,
      }),
      maxCallsPerRun: number(stored, K.maxCallsPerRun, AI_DEFAULTS.maxCallsPerRun, {
        min: 0,
        max: 10_000,
        integer: true,
      }),
    },
    data: {
      finnhubApiKey: optionalText(stored, K.finnhubApiKey, process.env.FINNHUB_API_KEY),
      tiingoApiKey: optionalText(stored, K.tiingoApiKey, process.env.TIINGO_API_KEY),
      secUserAgent: optionalText(stored, K.secUserAgent, process.env.SEC_USER_AGENT),
    },
    scoring: buildScoringConfig(stored),
  };
}

export function getAiSettings(): AiSettings {
  return getAppConfig().ai;
}

export function getDataSettings(): DataSettings {
  return getAppConfig().data;
}

export function getScoringConfig(): ScoringConfig {
  return getAppConfig().scoring;
}
