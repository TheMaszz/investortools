/**
 * Keys ของค่าที่แก้ได้จากหน้า /settings
 * เก็บในตาราง app_settings (SQLite) และใช้แทน .env เมื่อมีการบันทึกค่า
 */
export const SETTING_KEYS = {
  aiProvider: "ai.provider",
  aiFallbackProvider: "ai.fallback",

  geminiApiKey: "ai.gemini.api_key",
  geminiModel: "ai.gemini.model",
  geminiThinkingBudget: "ai.gemini.thinking_budget",

  ollamaHost: "ai.ollama.host",
  ollamaModel: "ai.ollama.model",

  groqApiKey: "ai.groq.api_key",
  groqModel: "ai.groq.model",

  newsPerSymbol: "ai.news_per_symbol",
  maxCallsPerRun: "ai.max_calls_per_run",

  finnhubApiKey: "data.finnhub.api_key",
  tiingoApiKey: "data.tiingo.api_key",
  secUserAgent: "data.sec.user_agent",
  dataMode: "data_mode",

  cronSecret: "cron.secret",

  weightFundamentals: "scoring.weight.fundamentals",
  weightValuation: "scoring.weight.valuation",
  weightNews: "scoring.weight.news",
  weightTechnical: "scoring.weight.technical",

  thresholdBuy: "scoring.threshold.buy",
  thresholdHold: "scoring.threshold.hold",
  thresholdTrim: "scoring.threshold.trim",

  maxPositionWeight: "scoring.risk.max_position_weight",
  maxSectorWeight: "scoring.risk.max_sector_weight",
  etfCap: "scoring.risk.etf_cap",
  etfSectorCap: "scoring.risk.etf_sector_cap",
  atrStopMultiple: "scoring.risk.atr_stop_multiple",
  atrTargetMultiple: "scoring.risk.atr_target_multiple",
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

/** ค่าที่เป็นความลับ: ไม่ส่งค่าจริงกลับไปที่เบราว์เซอร์ */
export const SECRET_SETTING_KEYS: SettingKey[] = [
  SETTING_KEYS.geminiApiKey,
  SETTING_KEYS.groqApiKey,
  SETTING_KEYS.finnhubApiKey,
  SETTING_KEYS.tiingoApiKey,
  SETTING_KEYS.cronSecret,
];
