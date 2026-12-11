"use server";

import { revalidatePath } from "next/cache";
import { runDailyJob, type JobReport } from "@/lib/jobs/daily";
import { deleteSetting, setSetting } from "@/lib/db/repositories/settings";
import { SETTING_KEYS as K } from "@/config/settings-keys";
import { AI_PROVIDERS, type AiProviderId } from "@/lib/env";
import { checkConnections } from "@/lib/settings/connection-check";
import type { ConnectionReport } from "@/lib/settings/connection-types";
import type { SettingsFormState } from "@/lib/validation/settings";

export interface RunJobResult {
  ok: boolean;
  report?: JobReport;
  error?: string;
}

function textValue(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function numberValue(
  formData: FormData,
  key: string,
  label: string,
  options: { min: number; max: number; integer?: boolean },
) {
  const raw = textValue(formData, key);
  if (!raw) throw new Error(`กรอก ${label}`);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) throw new Error(`${label} ต้องเป็นตัวเลข`);
  if (parsed < options.min || parsed > options.max) {
    throw new Error(`${label} ต้องอยู่ระหว่าง ${options.min} ถึง ${options.max}`);
  }
  return options.integer ? Math.round(parsed) : parsed;
}

function fractionFromPercent(value: number) {
  return Math.round((value / 100) * 10_000) / 10_000;
}

function saveOptionalText(key: string, value: string) {
  if (value) setSetting(key, value);
  else deleteSetting(key);
}

function saveSecret(key: string, value: string) {
  // เว้นว่าง = คงค่าที่บันทึกไว้เดิม (ถ้ามี) หรือใช้ค่าจาก .env
  if (value) setSetting(key, value);
}

export async function saveSettingsAction(
  _previous: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  try {
    const provider = textValue(formData, K.aiProvider).toLowerCase();
    const fallbackProvider = textValue(formData, K.aiFallbackProvider).toLowerCase();
    if (!AI_PROVIDERS.includes(provider as AiProviderId)) {
      throw new Error("AI provider ไม่ถูกต้อง");
    }
    if (!AI_PROVIDERS.includes(fallbackProvider as AiProviderId)) {
      throw new Error("AI provider สำรองไม่ถูกต้อง");
    }

    const weightFundamentals = fractionFromPercent(
      numberValue(formData, K.weightFundamentals, "น้ำหนักพื้นฐาน", { min: 0, max: 100 }),
    );
    const weightValuation = fractionFromPercent(
      numberValue(formData, K.weightValuation, "น้ำหนักมูลค่า", { min: 0, max: 100 }),
    );
    const weightNews = fractionFromPercent(
      numberValue(formData, K.weightNews, "น้ำหนักข่าว", { min: 0, max: 100 }),
    );
    const weightTechnical = fractionFromPercent(
      numberValue(formData, K.weightTechnical, "น้ำหนักเทคนิค", { min: 0, max: 100 }),
    );
    if (weightFundamentals + weightValuation + weightNews + weightTechnical <= 0) {
      throw new Error("น้ำหนักรวมต้องมากกว่า 0");
    }

    const thresholdBuy = numberValue(formData, K.thresholdBuy, "เกณฑ์ซื้อ", {
      min: 0,
      max: 100,
      integer: true,
    });
    const thresholdHold = numberValue(formData, K.thresholdHold, "เกณฑ์ถือ", {
      min: 0,
      max: 100,
      integer: true,
    });
    const thresholdTrim = numberValue(formData, K.thresholdTrim, "เกณฑ์ลด", {
      min: 0,
      max: 100,
      integer: true,
    });
    if (!(thresholdBuy > thresholdHold && thresholdHold > thresholdTrim)) {
      throw new Error("เกณฑ์ต้องเรียงจากสูงไปต่ำ: ซื้อ > ถือ > ลด");
    }

    const maxPositionWeight = fractionFromPercent(
      numberValue(formData, K.maxPositionWeight, "เพดานหุ้นเดี่ยว", { min: 0, max: 100 }),
    );
    const maxSectorWeight = fractionFromPercent(
      numberValue(formData, K.maxSectorWeight, "เพดานกลุ่มธุรกิจ", { min: 0, max: 100 }),
    );
    const etfCap = fractionFromPercent(
      numberValue(formData, K.etfCap, "เพดาน ETF ตลาดกว้าง", { min: 0, max: 100 }),
    );
    const etfSectorCap = fractionFromPercent(
      numberValue(formData, K.etfSectorCap, "เพดาน ETF เฉพาะกลุ่ม", { min: 0, max: 100 }),
    );

    const geminiThinkingBudget = numberValue(
      formData,
      K.geminiThinkingBudget,
      "Gemini thinking budget",
      { min: 0, max: 100_000, integer: true },
    );
    const newsPerSymbol = numberValue(formData, K.newsPerSymbol, "จำนวนข่าวต่อหุ้น", {
      min: 0,
      max: 5,
      integer: true,
    });
    const maxCallsPerRun = numberValue(
      formData,
      K.maxCallsPerRun,
      "เพดานการเรียก AI ต่อรอบ",
      { min: 0, max: 10_000, integer: true },
    );
    const atrStopMultiple = numberValue(formData, K.atrStopMultiple, "ตัวคูณ ATR จุดยอมแพ้", {
      min: 0.1,
      max: 20,
    });
    const atrTargetMultiple = numberValue(
      formData,
      K.atrTargetMultiple,
      "ตัวคูณ ATR เป้าหมาย",
      { min: 0.1, max: 20 },
    );

    setSetting(K.aiProvider, provider);
    setSetting(K.aiFallbackProvider, fallbackProvider);
    saveOptionalText(K.geminiModel, textValue(formData, K.geminiModel));
    setSetting(K.geminiThinkingBudget, String(geminiThinkingBudget));
    saveOptionalText(K.ollamaHost, textValue(formData, K.ollamaHost));
    saveOptionalText(K.ollamaModel, textValue(formData, K.ollamaModel));
    saveOptionalText(K.groqModel, textValue(formData, K.groqModel));
    setSetting(K.newsPerSymbol, String(newsPerSymbol));
    setSetting(K.maxCallsPerRun, String(maxCallsPerRun));

    saveSecret(K.geminiApiKey, textValue(formData, K.geminiApiKey));
    saveSecret(K.groqApiKey, textValue(formData, K.groqApiKey));
    saveSecret(K.finnhubApiKey, textValue(formData, K.finnhubApiKey));
    saveSecret(K.tiingoApiKey, textValue(formData, K.tiingoApiKey));
    saveSecret(K.cronSecret, textValue(formData, K.cronSecret));
    saveOptionalText(K.secUserAgent, textValue(formData, K.secUserAgent));

    setSetting(K.dataMode, formData.get(K.dataMode) === "on" ? "demo" : "live");

    setSetting(K.weightFundamentals, String(weightFundamentals));
    setSetting(K.weightValuation, String(weightValuation));
    setSetting(K.weightNews, String(weightNews));
    setSetting(K.weightTechnical, String(weightTechnical));
    setSetting(K.thresholdBuy, String(thresholdBuy));
    setSetting(K.thresholdHold, String(thresholdHold));
    setSetting(K.thresholdTrim, String(thresholdTrim));
    setSetting(K.maxPositionWeight, String(maxPositionWeight));
    setSetting(K.maxSectorWeight, String(maxSectorWeight));
    setSetting(K.etfCap, String(etfCap));
    setSetting(K.etfSectorCap, String(etfSectorCap));
    setSetting(K.atrStopMultiple, String(atrStopMultiple));
    setSetting(K.atrTargetMultiple, String(atrTargetMultiple));

    revalidatePath("/", "layout");

    return { ok: true, message: "บันทึกการตั้งค่าแล้ว" };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "บันทึกการตั้งค่าไม่สำเร็จ",
    };
  }
}

/** ตรวจสอบการเชื่อมต่อ API ทุกตัว ใช้ใน dashboard ของหน้า /settings */
export async function checkConnectionsAction(): Promise<ConnectionReport> {
  return checkConnections();
}

export async function runDailyJobAction(): Promise<RunJobResult> {
  try {
    const report = await runDailyJob();
    revalidatePath("/", "layout");
    return { ok: true, report };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "งานรายวันล้มเหลว ลองอีกครั้ง",
    };
  }
}
