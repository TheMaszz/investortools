import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { getDb } from "@/lib/db/client";
import { insertNews, newsForSymbol } from "@/lib/db/repositories/news";
import { analyzePendingNews, newsInputHash } from "@/lib/jobs/analyze-news";
import type { NewsClassification, NewsInput } from "@/lib/ai/types";
import { useMemoryDb } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T01:00:00Z");

function seed(symbol: string, headline: string, hoursAgo = 5) {
  insertNews({
    symbol,
    publishedAt: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
    source: "Reuters",
    headline,
    summary: `เนื้อหา ${headline}`,
    url: `https://news.example.com/${headline}`,
  });
}

function fakeClassify(overrides: (input: NewsInput) => Partial<NewsClassification> = () => ({})) {
  const inputs: NewsInput[] = [];
  return {
    inputs,
    classify: async (input: NewsInput) => {
      inputs.push(input);
      const value: NewsClassification = {
        sentiment: 0.6,
        importance: 4,
        relevance: 0.9,
        summary: `AI สรุป ${input.headline}`,
        tags: ["earnings"],
        reasons: [{ kind: "entry", text: "ยอดขายเกินคาด", sourceId: input.sourceId }],
        ...overrides(input),
      };
      return { value, model: "fake-model", providerId: "gemini" };
    },
  };
}

beforeEach(() => {
  useMemoryDb();
});

test("ข่าวดิบถูกวิเคราะห์และบันทึกเหตุผลที่ผ่านการตรวจที่มา", async () => {
  seed("AAA", "A1");
  const { classify, inputs } = fakeClassify();
  const report = await analyzePendingNews(["AAA"], { classify, now: NOW, maxCalls: 10, perSymbol: 5 });

  assert.equal(report.analyzed, 1);
  assert.equal(report.aiCalls, 1);
  const [item] = newsForSymbol("AAA");
  assert.equal(item.model, "fake-model");
  assert.equal(item.sentiment, 0.6);
  assert.deepEqual(item.reasons, [{ kind: "entry", text: "ยอดขายเกินคาด" }]);
  assert.equal(inputs[0].sourceId, `news:${item.id}`);
});

test("ทิ้งเหตุผลที่อ้างที่มาไม่ตรงหรือรูปแบบผิด แต่ยังเก็บ sentiment ที่วิเคราะห์ได้", async () => {
  seed("AAA", "A1");
  const { classify } = fakeClassify((input) => ({
    reasons: [
      { kind: "entry", text: "อ้างข่าวอื่น", sourceId: "news:99999" },
      { kind: "risk", text: "ไม่มี sourceId" },
      { kind: "weird", text: "kind ผิด", sourceId: input.sourceId },
      { kind: "risk", text: "ถูกต้อง", sourceId: input.sourceId },
    ],
  }));
  const report = await analyzePendingNews(["AAA"], { classify, now: NOW, maxCalls: 10, perSymbol: 5 });

  assert.equal(report.droppedReasons, 3);
  const [item] = newsForSymbol("AAA");
  assert.deepEqual(item.reasons, [{ kind: "risk", text: "ถูกต้อง" }]);
  assert.equal(item.sentiment, 0.6);
});

test("ข่าวที่วิเคราะห์แล้วไม่ถูกเลือกอีก รันซ้ำไม่เรียก AI", async () => {
  seed("AAA", "A1");
  const first = fakeClassify();
  await analyzePendingNews(["AAA"], { classify: first.classify, now: NOW, maxCalls: 10, perSymbol: 5 });

  const second = fakeClassify();
  const report = await analyzePendingNews(["AAA"], { classify: second.classify, now: NOW, maxCalls: 10, perSymbol: 5 });
  assert.equal(report.pending, 0);
  assert.equal(second.inputs.length, 0);
  assert.equal((getDb().prepare("SELECT COUNT(*) AS n FROM analyses").get() as { n: number }).n, 1);
});

test("แคชตาม input hash: เนื้อหาเดิมที่กลับเป็นข่าวดิบ ใช้ผลเดิมโดยไม่เรียก AI และไม่บันทึก analyses ซ้ำ", async () => {
  seed("AAA", "A1");
  const first = fakeClassify();
  await analyzePendingNews(["AAA"], { classify: first.classify, now: NOW, maxCalls: 10, perSymbol: 5 });
  const [item] = newsForSymbol("AAA");
  assert.equal(newsInputHash(item), newsInputHash({ ...item }));

  getDb()
    .prepare("UPDATE news_items SET model = NULL, sentiment = 0, reasons = '[]', summary = 'เนื้อหา A1' WHERE id = ?")
    .run(item.id);

  const second = fakeClassify();
  const report = await analyzePendingNews(["AAA"], { classify: second.classify, now: NOW, maxCalls: 0, perSymbol: 0 });

  assert.equal(report.cacheHits, 1);
  assert.equal(report.aiCalls, 0);
  assert.equal(second.inputs.length, 0);
  const [restored] = newsForSymbol("AAA");
  assert.equal(restored.model, "fake-model");
  assert.equal(restored.sentiment, 0.6);
  assert.deepEqual(restored.reasons, [{ kind: "entry", text: "ยอดขายเกินคาด" }]);
  assert.equal((getDb().prepare("SELECT COUNT(*) AS n FROM analyses").get() as { n: number }).n, 1);
});

test("เนื้อหาข่าวเปลี่ยน hash เปลี่ยน (ไม่ใช้แคชผิดข่าว)", () => {
  const base = { symbol: "AAA", headline: "H", summary: "S", source: "R", publishedAt: "2026-12-01T00:00:00Z" };
  assert.notEqual(newsInputHash(base), newsInputHash({ ...base, summary: "S2" }));
  assert.notEqual(newsInputHash(base), newsInputHash({ ...base, symbol: "BBB" }));
  assert.equal(newsInputHash(base), newsInputHash({ ...base }));
});

test("เคารพเพดานการเรียก AI ต่อรอบและต่อหุ้น แล้วทำที่เหลือในรอบถัดไป", async () => {
  seed("AAA", "A1", 1);
  seed("AAA", "A2", 2);
  seed("AAA", "A3", 3);
  seed("BBB", "B1", 4);

  const first = fakeClassify();
  const r1 = await analyzePendingNews(["AAA", "BBB"], { classify: first.classify, now: NOW, maxCalls: 3, perSymbol: 2 });
  assert.equal(r1.aiCalls, 3);
  assert.equal(r1.pending, 4);
  assert.equal(first.inputs.filter((input) => input.symbol === "AAA").length, 2);

  const second = fakeClassify();
  const r2 = await analyzePendingNews(["AAA", "BBB"], { classify: second.classify, now: NOW, maxCalls: 10, perSymbol: 2 });
  assert.equal(r2.pending, 1, "เหลือเฉพาะที่ยังไม่ได้วิเคราะห์");
  assert.equal(second.inputs.length, 1);
});

test("โควตา AI เต็มแล้วหยุดทันที ข่าวที่เหลือยังเป็นข่าวดิบ ไม่สูญหาย", async () => {
  seed("AAA", "A1", 1);
  seed("AAA", "A2", 2);
  let calls = 0;
  const report = await analyzePendingNews(["AAA"], {
    now: NOW,
    maxCalls: 10,
    perSymbol: 5,
    classify: async () => {
      calls += 1;
      throw new Error("Gemini ถึงโควตาการใช้งานแล้ว (429)");
    },
  });

  assert.equal(calls, 1);
  assert.equal(report.quotaStopped, true);
  assert.equal(report.analyzed, 0);
  assert.equal(newsForSymbol("AAA").length, 2);
  assert.ok(newsForSymbol("AAA").every((item) => item.model === null));
});

test("AI ล้มเหลวด้วยเหตุอื่นกับข่าวหนึ่ง ไม่กระทบข่าวถัดไป", async () => {
  seed("AAA", "A1", 1);
  seed("AAA", "A2", 2);
  let n = 0;
  const report = await analyzePendingNews(["AAA"], {
    now: NOW,
    maxCalls: 10,
    perSymbol: 5,
    classify: async (input) => {
      n += 1;
      if (n === 1) throw new Error("JSON ผิดรูปแบบ");
      return {
        value: { sentiment: 0.1, importance: 3, relevance: 1, summary: input.headline, tags: [], reasons: [] },
        model: "m",
        providerId: "gemini",
      };
    },
  });
  assert.equal(report.failed, 1);
  assert.equal(report.analyzed, 1);
});

test("ส่งให้ AI เฉพาะ ticker และข้อความสาธารณะของข่าว ไม่มีข้อมูลพอร์ต", async () => {
  getDb()
    .prepare("INSERT INTO holdings (symbol, shares, avg_cost, sector, notes) VALUES ('AAA', 1234.5, 98.76, 'Tech', 'เก็บยาว')")
    .run();
  seed("AAA", "A1");
  const { classify, inputs } = fakeClassify();
  await analyzePendingNews(["AAA"], { classify, now: NOW, maxCalls: 10, perSymbol: 5 });

  assert.deepEqual(Object.keys(inputs[0]).sort(), ["headline", "publishedAt", "source", "sourceId", "summary", "symbol"]);
  const serialized = JSON.stringify(inputs);
  for (const secret of ["1234.5", "98.76", "Tech", "เก็บยาว"]) assert.equal(serialized.includes(secret), false);
});

test("ไม่วิเคราะห์ข่าวเก่าเกิน 30 วัน", async () => {
  seed("AAA", "OLD", 24 * 40);
  const { classify, inputs } = fakeClassify();
  const report = await analyzePendingNews(["AAA"], { classify, now: NOW, maxCalls: 10, perSymbol: 5 });
  assert.equal(report.pending, 0);
  assert.equal(inputs.length, 0);
});
