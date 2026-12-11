import type { AiProviderId } from "@/lib/env";

export interface SettingsFormValues {
  provider: AiProviderId;
  fallbackProvider: AiProviderId;
  geminiKeySet: boolean;
  geminiModel: string;
  geminiThinkingBudget: number;
  groqKeySet: boolean;
  groqModel: string;
  ollamaHost: string;
  ollamaModel: string;
  newsPerSymbol: number;
  maxCallsPerRun: number;
  finnhubKeySet: boolean;
  tiingoKeySet: boolean;
  secUserAgent: string;
  cronSecretSet: boolean;
  demoData: boolean;
  /** ค่าเปอร์เซ็นต์ 0–100 (แปลงเป็นสัดส่วนตอนบันทึก) */
  weights: {
    fundamentals: number;
    valuation: number;
    news: number;
    technical: number;
  };
  thresholds: { buy: number; hold: number; trim: number };
  /** ค่าเปอร์เซ็นต์ 0–100 (แปลงเป็นสัดส่วนตอนบันทึก) */
  risk: {
    maxPositionWeight: number;
    maxSectorWeight: number;
    etfCap: number;
    etfSectorCap: number;
  };
  atrStopMultiple: number;
  atrTargetMultiple: number;
}

export interface SettingsFormState {
  ok: boolean;
  error?: string;
  message?: string;
}
