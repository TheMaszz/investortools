import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { setSetting } from "@/lib/db/repositories/settings";
import { getAppConfig } from "@/lib/settings/app-config";
import { SETTING_KEYS as K } from "@/config/settings-keys";
import { DEFAULT_SCORING_CONFIG } from "@/config/scoring";
import { useMemoryDb } from "@/lib/testing/fixtures";

beforeEach(() => {
  useMemoryDb();
});

test("ไม่มีค่าที่บันทึก = ใช้ค่าเริ่มต้นของ scoring", () => {
  const config = getAppConfig();
  assert.equal(config.scoring.weights.fundamentals, DEFAULT_SCORING_CONFIG.weights.fundamentals);
  assert.equal(config.scoring.thresholds.buy, DEFAULT_SCORING_CONFIG.thresholds.buy);
  assert.equal(config.scoring.risk.caps.etf, DEFAULT_SCORING_CONFIG.risk.caps.etf);
  assert.equal(config.scoring.priceRules.atrStopMultiple, DEFAULT_SCORING_CONFIG.priceRules.atrStopMultiple);
});

test("ค่าน้ำหนักและเพดานที่บันทึกมีผล และ ETF ใช้เฉพาะข่าวกับเทคนิค", () => {
  setSetting(K.weightFundamentals, "0.4");
  setSetting(K.weightValuation, "0.1");
  setSetting(K.weightNews, "0.3");
  setSetting(K.weightTechnical, "0.2");
  setSetting(K.thresholdBuy, "80");
  setSetting(K.thresholdHold, "60");
  setSetting(K.thresholdTrim, "40");
  setSetting(K.maxPositionWeight, "0.1");
  setSetting(K.maxSectorWeight, "0.3");
  setSetting(K.etfCap, "0.6");
  setSetting(K.etfSectorCap, "0.2");
  setSetting(K.atrStopMultiple, "3");
  setSetting(K.atrTargetMultiple, "6");

  const config = getAppConfig();
  assert.equal(config.scoring.weights.fundamentals, 0.4);
  assert.deepEqual(config.scoring.etfWeights, {
    fundamentals: 0,
    valuation: 0,
    news: 0.3,
    technical: 0.2,
  });
  assert.deepEqual(config.scoring.thresholds, { buy: 80, hold: 60, trim: 40 });
  assert.equal(config.scoring.risk.maxPositionWeight, 0.1);
  assert.equal(config.scoring.risk.caps.stock, 0.1);
  assert.equal(config.scoring.risk.maxSectorWeight, 0.3);
  assert.equal(config.scoring.risk.caps.etf, 0.6);
  assert.equal(config.scoring.risk.caps.etf_sector, 0.2);
  assert.equal(config.scoring.priceRules.atrStopMultiple, 3);
  assert.equal(config.scoring.priceRules.atrTargetMultiple, 6);
});

test("API key ที่บันทึกทับ .env และค่าที่ไม่ได้บันทึก fallback ไป .env", () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "from-env";
  try {
    assert.equal(getAppConfig().ai.gemini.apiKey, "from-env");

    setSetting(K.geminiApiKey, "from-settings");
    assert.equal(getAppConfig().ai.gemini.apiKey, "from-settings");
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test("โหมดข้อมูลอ่านจาก data_mode ที่ seed ใช้อยู่", () => {
  setSetting(K.dataMode, "demo");
  assert.equal(getAppConfig().demoData, true);

  setSetting(K.dataMode, "live");
  assert.equal(getAppConfig().demoData, false);
});
