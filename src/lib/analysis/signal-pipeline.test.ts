import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildSymbolSignal, type PipelineInput, type PipelineSignal } from "@/lib/analysis/signal-pipeline";
import { extractSecMetrics, type SecMetrics } from "@/lib/analysis/sec-facts";
import { parseCompanyFacts } from "@/lib/providers/sec-edgar";
import type { NewsItem } from "@/lib/domain/types";
import { adjustConfidenceForCoverage } from "@/lib/scoring/score";
import { makeBars } from "@/lib/testing/fixtures";

const NOW = new Date("2026-12-09T01:00:00Z");
const END = "2026-12-08";

const nvdaMetrics = extractSecMetrics(
  parseCompanyFacts(
    JSON.parse(readFileSync(path.join(process.cwd(), "src/lib/analysis/fixtures/nvda-companyfacts.json"), "utf8")),
  ),
  "0001045810",
  NOW,
);

function news(id: number, sentiment: number, overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    symbol: "TEST",
    publishedAt: "2026-12-07T12:00:00.000Z",
    source: "Reuters",
    headline: `หัวข่าว ${id}`,
    summary: `สรุปข่าว ${id}`,
    url: `https://news.example.com/${id}`,
    sentiment,
    importance: 4,
    tags: [],
    model: "gemini-test",
    reasons: [],
    ...overrides,
  };
}

function expectSignal(result: ReturnType<typeof buildSymbolSignal>): PipelineSignal {
  assert.equal(result.kind, "signal", result.kind === "skipped" ? result.reason : "");
  return result as PipelineSignal;
}

function baseInput(overrides: Partial<PipelineInput> = {}): PipelineInput {
  const bars = makeBars({ symbol: "TEST", count: 300, endDate: END, close: (i) => 100 + i * 0.4 });
  return {
    symbol: "TEST",
    now: NOW,
    bars,
    quote: { price: bars.at(-1)!.close, asOf: "2026-12-09T00:30:00.000Z" },
    fundamentals: nvdaMetrics,
    news: [news(1, 0.8), news(2, 0.7), news(3, 0.6)],
    ...overrides,
  };
}

function allReasons(signal: PipelineSignal) {
  return signal.data.reasons;
}

test("ขาขึ้น ข้อมูลครบ: ทุกชั้น ok, coverage 100%, ได้ buy และเหตุผลทุกข้อมีที่มา", () => {
  const { signal, data } = expectSignal(buildSymbolSignal(baseInput()));

  assert.equal(signal.action, "buy");
  assert.equal(data.coverage, 1);
  for (const layer of Object.values(data.layers)) assert.equal(layer.status, "ok");
  assert.ok(signal.entryReasons.length > 0);

  for (const reason of allReasons({ kind: "signal", signal, data })) {
    assert.ok(reason.source, `เหตุผล "${reason.text}" ต้องมีที่มา`);
    if (reason.source.type === "filing") {
      assert.match(reason.source.filing.accession, /^\d{10}-\d{2}-\d{6}$/);
      assert.match(reason.source.filing.url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\//);
    }
    if (reason.source.type === "news") assert.ok(reason.source.url);
  }
  const kinds = new Set(allReasons({ kind: "signal", signal, data }).map((reason) => reason.source.type));
  assert.ok(kinds.has("filing") && kinds.has("metric") && kinds.has("news"));
});

test("บันทึกวันที่ของข้อมูลที่ใช้ (แท่งราคา ราคา quote งบ ข่าว)", () => {
  const { data, signal } = expectSignal(buildSymbolSignal(baseInput()));
  assert.equal(data.dataAsOf.priceBarDate, END);
  assert.equal(data.dataAsOf.quoteAt, "2026-12-09T00:30:00.000Z");
  assert.equal(data.dataAsOf.fundamentalsPeriodEnd, "2026-07-26");
  assert.equal(data.dataAsOf.fundamentalsAccession, "0001045810-26-000075");
  assert.equal(data.dataAsOf.newsLatestAt, "2026-12-07T12:00:00.000Z");
  assert.equal(signal.asOf, NOW.toISOString());
});

test("ขาลง พื้นฐานแย่: ได้ sell จากกฎ override พร้อมเหตุผลเสี่ยงที่อ้าง filing", () => {
  const weak: SecMetrics = {
    ...nvdaMetrics,
    revenueGrowthPct: -12,
    epsGrowthPct: -35,
    grossMarginPct: 22,
    operatingMarginPct: 2,
    debtToEquity: 3.1,
    freeCashFlowMarginPct: -6,
    epsTtm: -0.4,
  };
  const bars = makeBars({ symbol: "TEST", count: 300, endDate: END, close: (i) => 220 - i * 0.4 });
  const { signal, data } = expectSignal(
    buildSymbolSignal({
      ...baseInput(),
      bars,
      quote: { price: bars.at(-1)!.close, asOf: "2026-12-09T00:30:00.000Z" },
      fundamentals: weak,
      news: [news(1, -0.8), news(2, -0.6), news(3, -0.7)],
    }),
  );

  assert.equal(signal.action, "sell");
  assert.ok(signal.riskReasons.length >= 3);
  assert.equal(data.layers.valuation.status, "none", "EPS ติดลบ ต้องไม่ให้คะแนนมูลค่า");
  assert.match(data.layers.valuation.missing[0], /EPS ติดลบ/);
  const overrideReason = data.reasons.find((reason) => reason.text.includes("คะแนนพื้นฐานต่ำกว่า 30"));
  assert.ok(overrideReason);
  assert.equal(overrideReason.source.type, "metric");
  assert.ok(signal.stop != null && signal.target != null);
});

test("ETF ไม่มีงบ: ชั้นพื้นฐานและมูลค่า = ไม่มีข้อมูล, น้ำหนักที่เหลือถูก normalize, ความมั่นใจลดลง", () => {
  const full = expectSignal(buildSymbolSignal(baseInput()));
  const etf = expectSignal(
    buildSymbolSignal(
      baseInput({ fundamentals: null, fundamentalsUnavailable: "ETF ไม่มีงบ XBRL ใน SEC" }),
    ),
  );

  assert.equal(etf.data.layers.fundamentals.status, "none");
  assert.equal(etf.data.layers.valuation.status, "none");
  assert.deepEqual(etf.data.layers.fundamentals.missing, ["ETF ไม่มีงบ XBRL ใน SEC"]);
  assert.equal(etf.data.coverage, 0.45);
  assert.ok(etf.signal.confidence < full.signal.confidence);
  // คะแนนรวมคำนวณจากสองชั้นที่มี ไม่ใช่เติม 50 ให้ชั้นที่ขาด
  const expectedTotal =
    (etf.signal.scores.news * 0.25 + etf.signal.scores.technical * 0.2) / 0.45;
  assert.ok(Math.abs(etf.data.total - expectedTotal) < 0.1);
  assert.ok(etf.signal.summary?.includes("45%"));
});

const weakMetrics: SecMetrics = {
  ...nvdaMetrics,
  revenueGrowthPct: -12,
  epsGrowthPct: -35,
  grossMarginPct: 22,
  operatingMarginPct: 2,
  debtToEquity: 3.1,
  freeCashFlowMarginPct: -6,
  epsTtm: -0.4,
};

function etfInput(overrides: Partial<PipelineInput> = {}): PipelineInput {
  return baseInput({
    symbol: "ETFX",
    assetType: "etf",
    portfolioWeight: 0.3,
    fundamentals: null,
    fundamentalsUnavailable: "ไม่พบใน SEC company_tickers (ETF/กองทุนไม่มีงบ XBRL)",
    ...overrides,
  });
}

test("ETF ที่ไม่มีข้อมูลงบ: ไม่ถูก sell/trim เพราะชั้นงบ แม้ชั้นงบ/มูลค่าไม่มีคะแนน", () => {
  const { signal, data } = expectSignal(buildSymbolSignal(etfInput()));

  assert.ok(signal.action === "buy" || signal.action === "hold", `ได้ ${signal.action}`);
  assert.equal(data.layers.fundamentals.status, "skipped");
  assert.equal(data.layers.valuation.status, "skipped");
  assert.equal(data.layers.fundamentals.score, null);
  assert.equal(data.layers.valuation.score, null);
  assert.equal(
    data.reasons.some((reason) => reason.text.includes("คะแนนพื้นฐาน")),
    false,
    "ต้องไม่มีเหตุผลจากกฎ override ของงบ",
  );
});

test("ETF ข้ามงบเสมอ: แม้มีตัวเลขงบแย่ใน cache ก็ไม่ให้กฎ override sell ทำงาน (หุ้นปกติถูก sell)", () => {
  const input = { fundamentals: weakMetrics, news: [news(1, 0.8), news(2, 0.7), news(3, 0.6)] };

  const stock = expectSignal(buildSymbolSignal(baseInput(input)));
  assert.equal(stock.signal.action, "sell", "หุ้นที่งบแย่ต้องถูก override เป็น sell");
  assert.ok(stock.data.reasons.some((reason) => reason.text.includes("คะแนนพื้นฐานต่ำกว่า 30")));

  const etf = expectSignal(buildSymbolSignal(etfInput(input)));
  assert.notEqual(etf.signal.action, "sell");
  assert.notEqual(etf.signal.action, "trim");
  assert.equal(etf.data.layers.fundamentals.status, "skipped");
  assert.equal(etf.data.dataAsOf.fundamentalsAccession, null);
  assert.equal(etf.data.reasons.some((reason) => reason.source.type === "filing"), false);
});

test("ETF: ใช้ข่าวกับเทคนิค normalize น้ำหนักที่เหลือ coverage = 100% และสัดส่วนพอร์ตใต้เพดานไม่หัก/ไม่เพิ่มคะแนน", () => {
  const { signal, data } = expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: 0.5 })));
  const noPosition = expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: null })));

  assert.equal(data.coverage, 1);
  assert.equal(data.layers.fundamentals.status, "skipped");
  assert.equal(data.layers.valuation.status, "skipped");
  assert.equal(data.assetType, "etf");
  assert.deepEqual(data.portfolioGuard, { weight: 0.5, cap: 0.75, penalty: 0 });

  const expected = (signal.scores.news * 0.25 + signal.scores.technical * 0.2) / 0.45;
  assert.ok(Math.abs(data.total - expected) < 0.1, `รวม ${data.total} คาด ${expected}`);
  assert.equal(data.total, noPosition.data.total, "ใต้เพดานต้องไม่ต่างจากไม่มีข้อมูลสัดส่วน");
});

test("ETF สัดส่วนเกินเพดาน: หักจากคะแนนรวมเท่านั้น ยิ่งเกินยิ่งหัก ไม่เคยเพิ่มคะแนน พร้อมเหตุผลเสี่ยงที่มี", () => {
  const base = expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: 0.3 }))).data.total;
  const totals = [0.75, 0.8, 0.9, 1].map(
    (weight) => expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: weight }))).data,
  );

  assert.equal(totals[0].total, base, "เท่าเพดานพอดียังไม่หัก");
  assert.equal(totals[0].portfolioGuard?.penalty, 0);
  assert.equal(totals[2].portfolioGuard?.penalty, 8); // 20 × ((0.9 / 0.75 − 1) / 0.5)
  assert.ok(Math.abs(totals[2].total - (base - 8)) < 0.11);
  for (let index = 1; index < totals.length; index += 1) {
    assert.ok(totals[index].total <= totals[index - 1].total, "สัดส่วนมากขึ้นคะแนนต้องไม่เพิ่ม");
    assert.ok(totals[index].total <= base);
  }

  const reason = totals[2].reasons.find((item) => item.text.includes("เกินเพดาน"));
  assert.ok(reason && reason.kind === "risk" && reason.source.type === "metric");
  assert.equal(totals[0].reasons.some((item) => item.text.includes("เกินเพดาน")), false);
});

test("ETF เฉพาะกลุ่ม/ธีมใช้เพดาน 25% ต่ำกว่า ETF ตลาดกว้าง", () => {
  const broad = expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: 0.4 }))).data;
  const sector = expectSignal(
    buildSymbolSignal(etfInput({ assetType: "etf_sector", portfolioWeight: 0.4 })),
  ).data;

  assert.equal(broad.portfolioGuard?.penalty, 0);
  assert.equal(sector.portfolioGuard?.cap, 0.25);
  assert.equal(sector.portfolioGuard?.penalty, 20); // 0.4 = 1.6 เท่าของเพดาน เกิน 1.5 เท่า จึงหักเต็ม 20
  assert.equal(sector.layers.fundamentals.status, "skipped");
});

test("ETF ที่ไม่ได้ถืออยู่: ไม่มีสัดส่วนให้เทียบ ไม่หักคะแนน และบอกว่าไม่มีข้อมูล", () => {
  const { data } = expectSignal(buildSymbolSignal(etfInput({ portfolioWeight: null })));

  assert.deepEqual(data.portfolioGuard, { weight: null, cap: 0.75, penalty: 0 });
  assert.equal(data.coverage, 1);
});

test("หุ้นปกติไม่มีตัวกันสัดส่วนพอร์ต และผลคำนวณไม่ขึ้นกับสัดส่วนที่ส่งมา", () => {
  const a = expectSignal(buildSymbolSignal(baseInput()));
  const b = expectSignal(buildSymbolSignal(baseInput({ portfolioWeight: 0.9 })));

  assert.equal(a.data.portfolioGuard, undefined);
  assert.equal(a.data.assetType, "stock");
  assert.equal(a.data.total, b.data.total);
  assert.equal(a.data.inputHash, b.data.inputHash);
});

test("หุ้นที่ไม่มีข้อมูลงบและคะแนนรวมต่ำ: ไม่อ้างกฎ override ของงบ (ตัดสินจากคะแนนรวมเท่านั้น)", () => {
  const bars = makeBars({ symbol: "TEST", count: 300, endDate: END, close: (i) => 220 - i * 0.4 });
  const { signal, data } = expectSignal(
    buildSymbolSignal(
      baseInput({
        bars,
        quote: { price: bars.at(-1)!.close, asOf: NOW.toISOString() },
        fundamentals: null,
        news: [news(1, -0.9), news(2, -0.8), news(3, -0.9)],
      }),
    ),
  );

  assert.equal(data.layers.fundamentals.status, "none");
  assert.ok(data.total < 30, `คะแนนรวม ${data.total}`);
  assert.equal(signal.action, "sell");
  assert.equal(data.reasons.some((reason) => reason.text.includes("คะแนนพื้นฐาน")), false);
  // ความมั่นใจต้องมาจากคะแนนรวม ไม่ใช่ค่าคงที่ 88 ของกฎ override งบ
  const fromTotal = adjustConfidenceForCoverage(Math.min(95, 50 + Math.abs(data.total - 50)), data.coverage);
  assert.equal(signal.confidence, fromTotal);
  assert.notEqual(signal.confidence, adjustConfidenceForCoverage(88, data.coverage));
});

test("ข้อมูลราคาไม่ถึง 200 แท่ง: ชั้นเทคนิคเป็น partial และลดน้ำหนักครึ่งหนึ่ง", () => {
  const bars = makeBars({ symbol: "TEST", count: 120, endDate: END, close: (i) => 100 + i * 0.4 });
  const { data } = expectSignal(
    buildSymbolSignal(baseInput({ bars, quote: { price: bars.at(-1)!.close, asOf: NOW.toISOString() } })),
  );

  assert.equal(data.layers.technical.status, "partial");
  assert.ok(data.layers.technical.missing.includes("MA200"));
  assert.equal(data.coverage, 0.3 + 0.25 + 0.25 + 0.1);
});

test("ข้อมูลน้อยเกินไป (ราคา 30 แท่ง ไม่มีงบ ไม่มีข่าว): ไม่ออกสัญญาณ แจ้งเหตุผล", () => {
  const bars = makeBars({ symbol: "TEST", count: 30, endDate: END });
  const result = buildSymbolSignal({
    symbol: "TEST",
    now: NOW,
    bars,
    quote: null,
    fundamentals: null,
    news: [],
  });

  assert.equal(result.kind, "skipped");
  assert.equal(result.kind === "skipped" ? result.coverage : -1, 0);
  assert.match(result.kind === "skipped" ? result.reason : "", /ข้อมูลไม่พอออกสัญญาณ/);
  assert.equal(result.kind === "skipped" ? result.layers.technical.status : "", "none");
});

test("ข่าวที่ยังไม่ได้วิเคราะห์ไม่ถูกนับเป็นความเห็นกลาง ๆ", () => {
  const raw = [news(1, 0, { model: null }), news(2, 0, { model: null })];
  const { data } = expectSignal(buildSymbolSignal(baseInput({ news: raw })));

  assert.equal(data.layers.news.status, "none");
  assert.match(data.layers.news.missing.join(" "), /ยังไม่ได้วิเคราะห์/);
  assert.equal(data.coverage, 0.75);
});

test("ตัวเลขงบที่ไม่มีเลข filing อ้างอิง จะไม่ถูกแสดงเป็นเหตุผล", () => {
  const { data } = expectSignal(
    buildSymbolSignal(baseInput({ fundamentals: { ...nvdaMetrics, refs: {} } })),
  );
  assert.equal(data.reasons.filter((reason) => reason.source.type === "filing").length, 0);
});

test("เหตุผลจากข่าวใช้ข้อความที่ AI ให้ (ผ่านการตรวจที่มา) ผูกกับลิงก์ข่าว ไม่มีก็ใช้หัวข่าว", () => {
  const withAi = news(7, 0.9, { reasons: [{ kind: "entry", text: "ประกาศดีลใหม่ขนาดใหญ่" }] });
  const plain = news(8, -0.9, { summary: null });
  const { data } = expectSignal(buildSymbolSignal(baseInput({ news: [withAi, plain, news(9, 0.1)] })));

  const ai = data.reasons.find((reason) => reason.text === "ประกาศดีลใหม่ขนาดใหญ่");
  assert.ok(ai && ai.source.type === "news" && ai.source.newsId === 7);
  const fallback = data.reasons.find((reason) => reason.text === "หัวข่าว 8");
  assert.ok(fallback && fallback.kind === "risk");
  assert.equal(data.reasons.some((reason) => reason.source.type === "news" && reason.source.newsId === 9), false);
});

test("inputHash คงที่เมื่อ input เหมือนเดิม และเปลี่ยนเมื่อข่าวเปลี่ยน", () => {
  const a = expectSignal(buildSymbolSignal(baseInput()));
  const b = expectSignal(buildSymbolSignal(baseInput()));
  const c = expectSignal(buildSymbolSignal(baseInput({ news: [news(1, 0.8), news(2, 0.7), news(3, 0.6), news(4, 0.5)] })));
  assert.equal(a.data.inputHash, b.data.inputHash);
  assert.notEqual(a.data.inputHash, c.data.inputHash);
});

test("ราคาดิบกระโดด (split) แต่ adjusted ต่อเนื่อง: ตัวชี้วัดไม่เพี้ยน", () => {
  // ราคาดิบลด 4 เท่าตอนครึ่งทาง แต่ adjusted ขึ้นต่อเนื่อง
  const bars = makeBars({
    symbol: "TEST",
    count: 300,
    endDate: END,
    close: (i) => (i < 150 ? (100 + i * 0.4) * 4 : 100 + i * 0.4),
    adjFactor: (i) => (i < 150 ? 0.25 : 1),
  });
  const { data, signal } = expectSignal(
    buildSymbolSignal(baseInput({ bars, quote: { price: bars.at(-1)!.close, asOf: NOW.toISOString() } })),
  );
  assert.equal(data.layers.technical.status, "ok");
  assert.ok(signal.scores.technical >= 70, `คะแนนเทคนิค ${signal.scores.technical}`);
});
