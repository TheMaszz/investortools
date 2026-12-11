import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { checkConnections } from "@/lib/settings/connection-check";
import { useMemoryDb } from "@/lib/testing/fixtures";

const ENV_KEYS = [
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "FINNHUB_API_KEY",
  "TIINGO_API_KEY",
  "SEC_USER_AGENT",
  "CRON_SECRET",
  "OLLAMA_HOST",
] as const;

const originals = new Map<string, string | undefined>();
for (const key of ENV_KEYS) originals.set(key, process.env[key]);

beforeEach(() => {
  useMemoryDb();
  for (const key of ENV_KEYS) delete process.env[key];
  // ปิดไม่ให้เทสต์ยิง Ollama จริงในเครื่อง
  process.env.OLLAMA_HOST = "http://127.0.0.1:9";
});

after(() => {
  for (const key of ENV_KEYS) {
    const value = originals.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("ไม่มี key = รายงานว่ายังไม่ได้ตั้งค่า แต่ฐานข้อมูลยังพร้อม", async () => {
  const report = await checkConnections();
  const byId = Object.fromEntries(report.results.map((check) => [check.id, check]));

  for (const id of ["gemini", "groq", "finnhub", "tiingo", "sec", "cron"]) {
    assert.equal(byId[id]?.status, "missing", `${id} ควรเป็น missing`);
  }
  assert.equal(byId.database?.status, "ok");
  assert.notEqual(byId.ollama?.status, "ok");
  assert.ok(report.checkedAt.length > 0);
  assert.equal(report.results.length, 8);
});
