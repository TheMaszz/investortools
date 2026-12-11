import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import {
  fetchTiingoDailyBars,
  mapTiingoBars,
  tiingoBarsSchema,
  toTiingoSymbol,
  type TiingoBar,
} from "@/lib/providers/tiingo";
import { ProviderNotConfiguredError, ProviderRequestError } from "@/lib/providers/finnhub";
import {
  PriceAuthError,
  PriceNotFoundError,
  PriceRateLimitError,
} from "@/lib/providers/price-provider";
import { assessPriceHealth } from "@/lib/analysis/price-health";

/**
 * Fixture รูปแบบตอบกลับของ Tiingo (https://www.tiingo.com/documentation/end-of-day)
 * ใช้เฉพาะราคาปิดดิบ (close) ของ AAPL เป็นค่าจริงที่ทราบ: 2020-08-28 = 499.23 และ 2020-08-31 = 129.04
 * (ก่อน/หลัง split 4:1) ส่วน open/high/low/volume เป็นค่าประกอบเพื่อให้รูปแบบครบ ไม่ใช่ข้อมูลจริง
 * และ adj* คำนวณเฉพาะผลของ split (ไม่รวมปันผล) เพื่อให้ตรวจสอบด้วยมือได้
 */
const aaplAroundSplit: unknown[] = [
  {
    date: "2020-08-27T00:00:00.000Z",
    open: 504.72, high: 505.77, low: 498.31, close: 500.04, volume: 49_594_572,
    adjOpen: 126.18, adjHigh: 126.4425, adjLow: 124.5775, adjClose: 125.01, adjVolume: 198_378_288,
    divCash: 0, splitFactor: 1,
  },
  {
    date: "2020-08-28T00:00:00.000Z",
    open: 508.57, high: 509.94, low: 495.33, close: 499.23, volume: 46_907_479,
    adjOpen: 127.1425, adjHigh: 127.485, adjLow: 123.8325, adjClose: 124.8075, adjVolume: 187_629_916,
    divCash: 0, splitFactor: 1,
  },
  {
    date: "2020-08-31T00:00:00.000Z",
    open: 127.58, high: 131.0, low: 126.0, close: 129.04, volume: 225_702_700,
    adjOpen: 127.58, adjHigh: 131.0, adjLow: 126.0, adjClose: 129.04, adjVolume: 225_702_700,
    divCash: 0, splitFactor: 4,
  },
];

test("toTiingoSymbol แปลงจุดเป็นขีดและตัวพิมพ์ใหญ่", () => {
  assert.equal(toTiingoSymbol("BRK.B"), "BRK-B");
  assert.equal(toTiingoSymbol(" brk.a "), "BRK-A");
  assert.equal(toTiingoSymbol("nvda"), "NVDA");
});

test("แปลงแท่งราคา: ราคาปิดวันที่ทราบค่าตรงกับต้นทาง และเรียงเก่าไปใหม่", () => {
  const rows = tiingoBarsSchema.parse([...aaplAroundSplit].reverse());
  const { bars, rejected } = mapTiingoBars("aapl", rows);

  assert.equal(rejected, 0);
  assert.deepEqual(
    bars.map((bar) => bar.date),
    ["2020-08-27", "2020-08-28", "2020-08-31"],
  );
  assert.equal(bars.find((bar) => bar.date === "2020-08-28")?.close, 499.23);
  assert.equal(bars.find((bar) => bar.date === "2020-08-31")?.close, 129.04);
  assert.equal(bars[0].symbol, "AAPL");
  assert.equal(bars[0].source, "tiingo");
});

test("ชุด adjusted ไม่กระโดดข้ามวัน split แม้ราคาดิบลด 74%", () => {
  const { bars } = mapTiingoBars("AAPL", tiingoBarsSchema.parse(aaplAroundSplit));
  const raw = bars[2].close / bars[1].close - 1;
  const adjusted = bars[2].adjClose / bars[1].adjClose - 1;

  assert.ok(raw < -0.7, `ราคาดิบควรลดแรงตอน split (ได้ ${raw})`);
  assert.ok(Math.abs(adjusted) < 0.05, `adjusted ต้องต่อเนื่อง (ได้ ${adjusted})`);

  const health = assessPriceHealth("AAPL", bars, { today: "2020-09-01" });
  assert.equal(health.jumps.length, 0);

  // ถ้าใช้ราคาดิบเป็น adjusted (ไม่ได้ปรับ split) ตัวตรวจต้องจับได้
  const unadjusted = bars.map((bar) => ({ ...bar, adjClose: bar.close }));
  const flagged = assessPriceHealth("AAPL", unadjusted, { today: "2020-09-01" });
  assert.equal(flagged.jumps.length, 1);
  assert.equal(flagged.jumps[0].date, "2020-08-31");
});

test("ตัดแถวที่ราคาไม่สมเหตุสมผลและนับจำนวน", () => {
  const good = tiingoBarsSchema.parse(aaplAroundSplit)[0];
  const zeroClose: TiingoBar = { ...good, date: "2020-08-28", close: 0 };
  const inverted: TiingoBar = { ...good, date: "2020-08-31", high: 1, low: 2, adjHigh: 1, adjLow: 2 };
  const { bars, rejected } = mapTiingoBars("AAPL", [good, zeroClose, inverted]);

  assert.equal(bars.length, 1);
  assert.equal(rejected, 2);
});

test("zod ปฏิเสธข้อมูลที่ขาดฟิลด์ adjusted", () => {
  const broken = [{ ...(aaplAroundSplit[0] as object), adjClose: undefined }];
  assert.throws(() => tiingoBarsSchema.parse(broken));
});

const originalFetch = globalThis.fetch;
const originalKey = process.env.TIINGO_API_KEY;

beforeEach(() => {
  process.env.TIINGO_API_KEY = "test-key-123";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.TIINGO_API_KEY;
  else process.env.TIINGO_API_KEY = originalKey;
});

function mockFetch(status: number, body: unknown) {
  const calls: { url: URL; headers: Record<string, string> }[] = [];
  globalThis.fetch = (async (input: URL | string, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

test("เรียก endpoint ด้วย BRK-B, ส่ง token ทาง header ไม่ใส่ใน URL", async () => {
  const calls = mockFetch(200, aaplAroundSplit);
  const result = await fetchTiingoDailyBars("BRK.B", "2020-08-01");

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/tiingo/daily/BRK-B/prices");
  assert.equal(calls[0].url.searchParams.get("startDate"), "2020-08-01");
  assert.equal(calls[0].url.searchParams.has("token"), false);
  assert.equal(calls[0].headers.Authorization, "Token test-key-123");
  assert.equal(result.bars.length, 3);
  assert.equal(result.bars[0].symbol, "BRK.B");
});

test("404 / 429 / 401 / 5xx แปลงเป็น error ที่ job แยกแยะได้", async () => {
  mockFetch(404, { detail: "Not found." });
  await assert.rejects(fetchTiingoDailyBars("ZZZZ", "2020-01-01"), PriceNotFoundError);

  mockFetch(429, "hourly limit");
  await assert.rejects(fetchTiingoDailyBars("AAPL", "2020-01-01"), PriceRateLimitError);

  mockFetch(401, { detail: "Invalid token." });
  await assert.rejects(fetchTiingoDailyBars("AAPL", "2020-01-01"), PriceAuthError);

  mockFetch(500, "boom");
  await assert.rejects(fetchTiingoDailyBars("AAPL", "2020-01-01"), ProviderRequestError);
});

test("ไม่มี API key แล้วไม่ยิง request", async () => {
  delete process.env.TIINGO_API_KEY;
  const calls = mockFetch(200, []);
  await assert.rejects(fetchTiingoDailyBars("AAPL", "2020-01-01"), ProviderNotConfiguredError);
  assert.equal(calls.length, 0);
});

test("ตอบกลับที่ไม่ใช่อาร์เรย์ของแท่งราคาถูกปฏิเสธ ไม่เขียนข้อมูลเงียบ ๆ", async () => {
  mockFetch(200, { detail: "something else" });
  await assert.rejects(fetchTiingoDailyBars("AAPL", "2020-01-01"));
});
