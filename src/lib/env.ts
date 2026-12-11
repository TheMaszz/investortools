/**
 * AI provider ids ที่ระบบรองรับ
 * ค่าเริ่มต้นและ key ที่ใช้จริงอ่านจาก lib/settings/app-config (SQLite ก่อน แล้ว fallback ไป .env)
 */
export const AI_PROVIDERS = ["gemini", "ollama", "groq"] as const;

export type AiProviderId = (typeof AI_PROVIDERS)[number];
