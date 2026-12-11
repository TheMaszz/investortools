import assert from "node:assert/strict";
import { test } from "node:test";
import { newsDigestPrompt, newsPrompt, NEWS_PROMPT_VERSION } from "@/lib/ai/prompts";
import { newsSourceId, validateSourcedReasons } from "@/lib/ai/sources";
import { newsClassificationSchema, parseJsonWithSchema } from "@/lib/ai/json";
import type { NewsDigestInput } from "@/lib/ai/types";

test("validateSourcedReasons เก็บเฉพาะเหตุผลที่อ้างที่มาจริง และตัดซ้ำ", () => {
  const allowed = new Set([newsSourceId(7)]);
  const result = validateSourcedReasons(
    [
      { kind: "entry", text: "ดีลใหม่", sourceId: "news:7" },
      { kind: "entry", text: "ดีลใหม่", sourceId: "news:7" },
      { kind: "risk", text: "อ้างที่มาที่ไม่มี", sourceId: "news:8" },
      { kind: "risk", text: "   ", sourceId: "news:7" },
      { kind: "risk", text: "ไม่มี sourceId" },
      "ไม่ใช่ object",
      null,
      { kind: "risk", text: "ยาวเกิน ".repeat(100), sourceId: "news:7" },
    ],
    allowed,
  );

  assert.deepEqual(result.valid, [{ kind: "entry", text: "ดีลใหม่" }]);
  assert.equal(result.dropped, 6);
});

test("schema ของ AI ยอมรับ reasons ที่ผิดรูปแบบ (ไปตัดทีหลัง) แต่ไม่ล้มทั้งคำตอบ", () => {
  const parsed = parseJsonWithSchema(
    JSON.stringify({
      sentiment: 0.4,
      importance: 3,
      relevance: 0.8,
      summary: "สรุป",
      tags: [],
      reasons: [{ kind: "entry", text: "x", sourceId: "news:1" }, 42],
    }),
    newsClassificationSchema,
  );
  assert.equal(parsed.reasons.length, 2);

  const without = parseJsonWithSchema(
    JSON.stringify({ sentiment: 0, importance: 3, relevance: 1, summary: "s" }),
    newsClassificationSchema,
  );
  assert.deepEqual(without.reasons, []);
});

const FORBIDDEN = [
  "จำนวนหุ้น",
  "ต้นทุนเฉลี่ย",
  "ต้นทุนของฉัน",
  "มูลค่าพอร์ต",
  "น้ำหนักในพอร์ต",
  "weight",
  "shares",
  "avgCost",
  "กลุ่ม ",
  "sector",
];

test("prompt สรุปข่าวส่งแค่ ticker กับข้อความข่าวสาธารณะ", () => {
  const input: NewsDigestInput = {
    holdings: [{ symbol: "NVDA" }, { symbol: "VOO" }],
    news: [
      {
        id: 1,
        symbol: "NVDA",
        source: "Reuters",
        publishedAt: "2026-12-08T00:00:00Z",
        headline: "Nvidia announces new chip",
        summary: "รายละเอียดข่าว",
      },
    ],
  };
  const prompt = newsDigestPrompt(input);

  assert.ok(prompt.includes("- NVDA") && prompt.includes("- VOO"));
  assert.ok(prompt.includes("Nvidia announces new chip"));
  for (const word of FORBIDDEN) assert.equal(prompt.includes(word), false, `prompt มีคำว่า "${word}"`);

  const withExtra: NewsDigestInput = {
    // @ts-expect-error ชนิดข้อมูลต้องห้ามไม่ให้ใส่น้ำหนักหรือกลุ่มธุรกิจของพอร์ต
    holdings: [{ symbol: "NVDA", weightPct: 42.5, sector: "Tech" }],
    news: [],
  };
  assert.ok(withExtra);
});

test("prompt วิเคราะห์ข่าวอ้างรหัสที่มาและมีเวอร์ชันสำหรับล้างแคช", () => {
  const prompt = newsPrompt({
    sourceId: "news:12",
    symbol: "AAPL",
    headline: "Apple earnings",
    summary: null,
    source: "CNBC",
    publishedAt: "2026-12-08T00:00:00Z",
  });
  assert.ok(prompt.includes('"sourceId": "news:12"'));
  assert.ok(prompt.includes("AAPL"));
  for (const word of FORBIDDEN) assert.equal(prompt.includes(word), false, `prompt มีคำว่า "${word}"`);
  assert.ok(Number.isInteger(NEWS_PROMPT_VERSION) && NEWS_PROMPT_VERSION >= 2);
});
