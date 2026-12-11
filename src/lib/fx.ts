import { z } from "zod";
import { getSetting, setSetting } from "@/lib/db/repositories/settings";

const ENDPOINT = "https://open.er-api.com/v6/latest/USD";
const SETTING_KEY = "fx_usd_thb";
const REVALIDATE_SECONDS = 3600;

export interface FxRate {
  rate: number;
  asOf: string;
  stale: boolean;
}

const responseSchema = z.object({
  result: z.literal("success"),
  time_last_update_unix: z.number(),
  rates: z.object({ THB: z.number().positive() }),
});

const storedSchema = z.object({
  rate: z.number().positive(),
  asOf: z.string(),
});

function readStored(): { rate: number; asOf: string } | null {
  const raw = getSetting(SETTING_KEY);
  if (!raw) return null;
  try {
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * อัตรา USD→THB ล่าสุดจาก open.er-api.com (ไม่ต้องใช้ key อัปเดตวันละครั้ง)
 * ถ้าดึงไม่ได้จะใช้ค่าที่เคยบันทึกไว้ และถ้าไม่มีเลยจะคืน null เพื่อซ่อนยอดบาท
 */
export async function getUsdThbRate(): Promise<FxRate | null> {
  try {
    const response = await fetch(ENDPOINT, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`FX ${response.status}`);

    const data = responseSchema.parse(await response.json());
    const asOf = new Date(data.time_last_update_unix * 1000).toISOString();
    const rate = data.rates.THB;

    const stored = readStored();
    if (!stored || stored.rate !== rate || stored.asOf !== asOf) {
      setSetting(SETTING_KEY, JSON.stringify({ rate, asOf }));
    }
    return { rate, asOf, stale: false };
  } catch {
    const stored = readStored();
    return stored ? { ...stored, stale: true } : null;
  }
}
