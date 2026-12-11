import {
  closeDb,
  getDb,
} from "../src/lib/db/client";
import { createHolding } from "../src/lib/db/repositories/holdings";
import { upsertQuote } from "../src/lib/db/repositories/quotes";
import { addSignalOutcome, createSignal } from "../src/lib/db/repositories/signals";
import { insertNews } from "../src/lib/db/repositories/news";
import { upsertBrief } from "../src/lib/db/repositories/briefs";
import { insertEvent } from "../src/lib/db/repositories/calendar";
import { setSetting } from "../src/lib/db/repositories/settings";
import { buildSignalDraft } from "../src/lib/analysis/signal";
import type { LayerScores, SignalAction } from "../src/lib/domain/types";

/**
 * ข้อมูลตัวอย่างสำหรับลองหน้าจอ ห้ามใช้ตัดสินใจลงทุนจริง
 * แหล่งข่าวใช้ชื่อสมมติ "Demo Wire" เพื่อไม่ให้ปนกับข่าวจริง
 */

interface DemoStock {
  symbol: string;
  shares: number;
  avgCost: number;
  sector: string;
  startPrice: number;
  targetPrice: number;
  drift: number;
  volatility: number;
  seed: number;
  scores: LayerScores;
  entry: string[];
  risks: string[];
  summary: string;
}

const STOCKS: DemoStock[] = [
  {
    symbol: "NVDA",
    shares: 60,
    avgCost: 88.75,
    sector: "Technology",
    startPrice: 112,
    targetPrice: 176.42,
    drift: 0.005,
    volatility: 0.032,
    seed: 11,
    scores: { fundamentals: 82, valuation: 54, news: 88, technical: 74 },
    entry: [
      "รายได้ดาต้าเซ็นเตอร์โตต่อเนื่องสามไตรมาส",
      "Gross margin ยังสูงกว่า 70% แม้เพิ่มกำลังผลิต",
      "กระแสเงินสดอิสระเป็นบวกและหนี้ต่ำ",
    ],
    risks: [
      "P/E สูงกว่าค่าเฉลี่ยประวัติตัวเอง",
      "ลูกค้ารายใหญ่กระจุกตัว และอาจชะลอการลงทุน",
      "ราคาแกว่งแรงกว่า 3% ต่อวัน",
    ],
    summary:
      "พื้นฐานและกระแสข่าวยังหนุน แต่ราคาไม่ถูก จึงเข้าทีละไม้ในโซนที่กำหนด",
  },
  {
    symbol: "AAPL",
    shares: 42,
    avgCost: 168.4,
    sector: "Technology",
    startPrice: 205,
    targetPrice: 241.84,
    drift: 0.0015,
    volatility: 0.014,
    seed: 22,
    scores: { fundamentals: 78, valuation: 48, news: 62, technical: 70 },
    entry: [
      "กระแสเงินสดอิสระแข็งแรงและซื้อหุ้นคืนต่อเนื่อง",
      "ฐานบริการโตชดเชยฮาร์ดแวร์ที่โตช้า",
    ],
    risks: [
      "รายได้จีนยังไม่ฟื้นชัดเจน",
      "มูลค่าไม่ถูกเมื่อเทียบประวัติ 5 ปี",
    ],
    summary:
      "ถือต่อได้ตามแผน แต่ยังไม่ใช่จังหวะเพิ่ม เพราะมูลค่าไม่เหลือส่วนเผื่อความปลอดภัย",
  },
  {
    symbol: "MSFT",
    shares: 18,
    avgCost: 372.15,
    sector: "Technology",
    startPrice: 405,
    targetPrice: 438.62,
    drift: 0.0012,
    volatility: 0.012,
    seed: 33,
    scores: { fundamentals: 76, valuation: 45, news: 60, technical: 62 },
    entry: [
      "รายได้คลาวด์โตสองหลักและ margin ดีขึ้น",
      "สัญญาระยะยาวเพิ่มความคาดเดาได้ของรายได้",
    ],
    risks: [
      "การใช้จ่าย CAPEX สูงกดกระแสเงินสดระยะสั้น",
      "คู่แข่งด้าน AI ลดราคาเพื่อแย่งส่วนแบ่ง",
    ],
    summary: "คุณภาพธุรกิจดี แต่ราคาตึง ใช้โซนซื้อเดิมและไม่ไล่ราคา",
  },
  {
    symbol: "GOOGL",
    shares: 25,
    avgCost: 141.3,
    sector: "Communication Services",
    startPrice: 168,
    targetPrice: 208.15,
    drift: 0.002,
    volatility: 0.016,
    seed: 44,
    scores: { fundamentals: 78, valuation: 62, news: 76, technical: 70 },
    entry: [
      "รายได้โฆษณากลับมาโตและคลาวด์ขาดทุนน้อยลง",
      "P/E ยังต่ำกว่ากลุ่มเทคโนโลยีขนาดใหญ่",
    ],
    risks: [
      "คดี antitrust อาจกระทบโครงสร้างธุรกิจ",
      "ต้นทุน AI เพิ่มก่อนรายได้จะตามมา",
    ],
    summary: "มูลค่ายังพอมีส่วนเผื่อ และข่าวกฎหมายไม่ได้กระทบกระแสเงินสดทันที",
  },
  {
    symbol: "UNH",
    shares: 6,
    avgCost: 452.8,
    sector: "Health Care",
    startPrice: 460,
    targetPrice: 318.44,
    drift: -0.005,
    volatility: 0.018,
    seed: 55,
    scores: { fundamentals: 22, valuation: 55, news: 30, technical: 35 },
    entry: ["มูลค่าเริ่มถูกเมื่อเทียบกำไรในอดีต"],
    risks: [
      "อัตราส่วนค่าสินไหมเพิ่มต่อเนื่องสองไตรมาส",
      "guidance ลดลงและยังไม่เห็นจุดกลับตัว",
      "กำไรต่อหุ้นต่ำกว่าคาดอย่างมีนัยสำคัญ",
    ],
    summary:
      "thesis หลักพังจากต้นทุนค่ารักษาและ guidance ที่ลดลง ลดสถานะก่อนรอความชัดเจนรอบใหม่",
  },
  {
    symbol: "COST",
    shares: 5,
    avgCost: 705.6,
    sector: "Consumer Staples",
    startPrice: 790,
    targetPrice: 842.1,
    drift: 0.001,
    volatility: 0.01,
    seed: 66,
    scores: { fundamentals: 62, valuation: 22, news: 50, technical: 48 },
    entry: ["รูปแบบธุรกิจสม่ำเสมอและสมาชิกต่ออายุสูง"],
    risks: ["P/E สูงกว่ากลุ่มค้าปลีกมาก", "การเติบโตช้ากว่าที่ราคาสะท้อน"],
    summary: "ธุรกิจดีแต่ราคาตึงเกินไป ลดน้ำหนักบางส่วนเพื่อล็อกกำไร",
  },
];

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function dayISO(offsetDays: number) {
  // Today's point is "now", so the data never looks like it comes from the future.
  if (offsetDays === 0) return new Date();
  const date = new Date();
  date.setUTCHours(21, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date;
}

// เก็บย้อนหลัง 160 วัน เพื่อให้สัญญาณตัวอย่าง 120 วันก่อนมีผลตอบแทนครบ 90 วัน
function generateSeries(stock: DemoStock, days = 160) {
  const random = mulberry32(stock.seed);
  const raw = [stock.startPrice];
  for (let index = 1; index < days; index += 1) {
    const shock = (random() - 0.5) * stock.volatility;
    raw.push(raw[index - 1] * (1 + stock.drift + shock));
  }
  const scale = stock.targetPrice / raw[raw.length - 1];
  return raw.map((price) => round2(price * scale));
}

const ACTION_LABEL: Record<SignalAction, string> = {
  buy: "ซื้อ",
  hold: "ถือ",
  trim: "ลดสัดส่วน",
  sell: "ขาย",
};

function main() {
  const existing = getDb().prepare("SELECT COUNT(*) AS count FROM holdings").get() as {
    count: number;
  };

  if (existing.count > 0) {
    console.log("มีข้อมูลในพอร์ตอยู่แล้ว ไม่ทับข้อมูลเดิม");
    console.log("ถ้าต้องการเริ่มใหม่ ให้รัน npm run db:demo");
    closeDb();
    return;
  }

  const series = new Map<string, { date: Date; close: number }[]>();

  for (const stock of STOCKS) {
    const closes = generateSeries(stock);
    const points = closes.map((close, index) => ({
      date: dayISO(index - (closes.length - 1)),
      close,
    }));
    series.set(stock.symbol, points);

    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      const previous = index > 0 ? points[index - 1].close : point.close;
      upsertQuote({
        symbol: stock.symbol,
        asOf: point.date.toISOString(),
        price: point.close,
        changePct: previous > 0 ? ((point.close - previous) / previous) * 100 : 0,
      });
    }

    createHolding({
      symbol: stock.symbol,
      shares: stock.shares,
      avgCost: stock.avgCost,
      sector: stock.sector,
      account: "Webull Individual",
      openedAt: dayISO(-240).toISOString().slice(0, 10),
      notes: "ข้อมูลตัวอย่างสำหรับทดลองหน้าจอ",
    });
  }

  const now = new Date();
  const signalSummaries: string[] = [];
  let signalCount = 0;
  let outcomeCount = 0;

  for (const stock of STOCKS) {
    const history = series.get(stock.symbol)!;
    const closes = history.map((point) => point.close);
    const price = closes[closes.length - 1];

    const draft = buildSignalDraft({
      symbol: stock.symbol,
      price,
      atr14: price * stock.volatility * 1.4,
      scores: stock.scores,
      valuationStretched: stock.scores.valuation < 35,
    });

    createSignal({
      symbol: stock.symbol,
      asOf: now.toISOString(),
      action: draft.action,
      confidence: draft.confidence,
      priceAtSignal: price,
      buyZoneLow: draft.buyZoneLow,
      buyZoneHigh: draft.buyZoneHigh,
      target: draft.target,
      stop: draft.stop,
      scores: stock.scores,
      entryReasons: stock.entry,
      riskReasons: stock.risks,
      summary: stock.summary,
      model: "demo-seed",
    });
    signalCount += 1;

    if (draft.action !== "hold") {
      signalSummaries.push(`${stock.symbol}: ${ACTION_LABEL[draft.action]} · ความมั่นใจ ${draft.confidence}%`);
    }
  }

  // ประวัติเก่าเพื่อให้สมุดสัญญาณมีผลตอบแทนให้ดู
  const historyCases = [
    { symbol: "AAPL", offset: -120, action: "buy" as SignalAction, confidence: 71 },
    { symbol: "UNH", offset: -100, action: "sell" as SignalAction, confidence: 76 },
  ];

  for (const item of historyCases) {
    const history = series.get(item.symbol)!;
    const entryPoint = history.find((point) =>
      point.date.toISOString().startsWith(dayISO(item.offset).toISOString().slice(0, 10)),
    );
    if (!entryPoint) continue;

    const signal = createSignal({
      symbol: item.symbol,
      asOf: entryPoint.date.toISOString(),
      action: item.action,
      confidence: item.confidence,
      priceAtSignal: entryPoint.close,
      scores: {
        fundamentals: item.action === "buy" ? 70 : 30,
        valuation: 50,
        news: 55,
        technical: 50,
      },
      entryReasons: ["สัญญาณย้อนหลังสำหรับทดสอบสมุดบันทึก"],
      riskReasons: [],
      summary: "ข้อมูลตัวอย่างสำหรับทดสอบการติดตามผล",
      model: "demo-seed",
    });
    signalCount += 1;

    for (const horizon of [30, 90]) {
      const targetPoint = history.find((point) =>
        point.date
          .toISOString()
          .startsWith(dayISO(item.offset + horizon).toISOString().slice(0, 10)),
      );
      if (!targetPoint) continue;

      addSignalOutcome({
        signalId: signal.id,
        horizonDays: horizon,
        checkedAt: targetPoint.date.toISOString(),
        price: targetPoint.close,
        returnPct: ((targetPoint.close - entryPoint.close) / entryPoint.close) * 100,
      });
      outcomeCount += 1;
    }
  }

  const news = [
    {
      symbol: "NVDA",
      hoursAgo: 3,
      headline: "ผู้ผลิตชิปเปิดตัวสถาปัตยกรรมใหม่สำหรับงานดาต้าเซ็นเตอร์",
      summary:
        "ข่าวตัวอย่าง: บริษัทเปิดตัวชิปรุ่นใหม่และยืนยันกำหนดส่งมอบไตรมาสถัดไป มุมบวกต่อรายได้แต่ยังต้องรอดู margin",
      sentiment: 0.7,
      importance: 5,
      tags: ["product", "datacenter"],
    },
    {
      symbol: "UNH",
      hoursAgo: 6,
      headline: "บริษัทปรับประมาณการกำไรทั้งปีลง",
      summary:
        "ข่าวตัวอย่าง: ฝ่ายจัดการลด guidance จากต้นทุนค่ารักษาที่สูงขึ้น กระทบ thesis ด้าน margin โดยตรง",
      sentiment: -0.8,
      importance: 5,
      tags: ["guidance", "margin"],
    },
    {
      symbol: "GOOGL",
      hoursAgo: 9,
      headline: "หน่วยงานกำกับดูแลขอข้อมูลเพิ่มเติมเกี่ยวกับธุรกิจโฆษณา",
      summary:
        "ข่าวตัวอย่าง: คำขอข้อมูลยังไม่ใช่คำตัดสิน แต่เพิ่มความไม่แน่นอนด้านกฎหมายระยะกลาง",
      sentiment: -0.3,
      importance: 4,
      tags: ["regulation"],
    },
    {
      symbol: "AAPL",
      hoursAgo: 22,
      headline: "ยอดขายบริการเติบโตต่อเนื่องในไตรมาสล่าสุด",
      summary:
        "ข่าวตัวอย่าง: กลุ่มบริการชดเชยฮาร์ดแวร์ที่โตช้า ช่วยให้กระแสเงินสดคงที่",
      sentiment: 0.45,
      importance: 3,
      tags: ["services", "earnings"],
    },
    {
      symbol: "COST",
      hoursAgo: 30,
      headline: "อัตราการต่ออายุสมาชิกทรงตัวที่ระดับสูง",
      summary:
        "ข่าวตัวอย่าง: ฐานสมาชิกยังแข็งแรง แต่ราคาหุ้นสะท้อนความคาดหวังนี้ไปมากแล้ว",
      sentiment: 0.2,
      importance: 2,
      tags: ["membership"],
    },
    {
      symbol: "MSFT",
      hoursAgo: 38,
      headline: "ประกาศขยายกำลังการลงทุนศูนย์ข้อมูล",
      summary:
        "ข่าวตัวอย่าง: การลงทุนเพิ่มช่วยรองรับความต้องการ AI แต่กดกระแสเงินสดอิสระระยะสั้น",
      sentiment: 0.15,
      importance: 3,
      tags: ["capex", "cloud"],
    },
  ];

  for (const item of news) {
    insertNews({
      symbol: item.symbol,
      publishedAt: new Date(now.getTime() - item.hoursAgo * 3_600_000).toISOString(),
      source: "Demo Wire",
      headline: item.headline,
      summary: item.summary,
      sentiment: item.sentiment,
      importance: item.importance,
      tags: item.tags,
      model: "demo-seed",
    });
  }

  upsertBrief({
    date: now.toISOString().slice(0, 10),
    summary: "มี 3 หุ้นที่ต้องตัดสินใจ และ 1 ความเสี่ยงที่ควรลดก่อน",
    items: [
      ...signalSummaries.slice(0, 3).map((text) => ({
        kind: "signal" as const,
        symbol: text.split(":")[0] ?? null,
        text,
      })),
      {
        kind: "news" as const,
        symbol: "UNH",
        text: "guidance ลดลง กระทบ thesis ด้านต้นทุนค่ารักษา",
      },
      {
        kind: "risk" as const,
        symbol: "NVDA",
        text: "น้ำหนักเทคโนโลยีรวมสูงกว่าเพดานกลุ่ม 40% ควรจับตาก่อนเพิ่ม",
      },
    ],
  });

  const events = [
    { offset: 6, kind: "earnings" as const, symbol: "NVDA", title: "งบไตรมาสถัดไป (ตัวอย่าง)", detail: "คาดประกาศหลังตลาดปิด" },
    { offset: 12, kind: "earnings" as const, symbol: "AAPL", title: "งบไตรมาสถัดไป (ตัวอย่าง)", detail: "ติดตามยอดขายจีนและบริการ" },
    { offset: 15, kind: "macro" as const, symbol: null, title: "ประชุมธนาคารกลางสหรัฐ (ตัวอย่าง)", detail: "ดูท่าทีเรื่องดอกเบี้ย" },
    { offset: 21, kind: "dividend" as const, symbol: "COST", title: "วันขึ้นเครื่องหมายปันผล (ตัวอย่าง)", detail: null },
    { offset: 30, kind: "earnings" as const, symbol: "UNH", title: "งบไตรมาสถัดไป (ตัวอย่าง)", detail: "ดูอัตราส่วนค่าสินไหม" },
    { offset: 45, kind: "review" as const, symbol: null, title: "ทบทวนน้ำหนักพอร์ตประจำไตรมาส", detail: "เช็กเพดาน 15% และ 40%" },
  ];

  for (const event of events) {
    insertEvent({
      date: dayISO(event.offset).toISOString().slice(0, 10),
      kind: event.kind,
      symbol: event.symbol,
      title: event.title,
      detail: event.detail,
    });
  }

  setSetting("data_mode", "demo");
  setSetting("seeded_at", now.toISOString());

  console.log("เพิ่มข้อมูลตัวอย่างเรียบร้อย");
  console.log(
    `หุ้น ${STOCKS.length} ตัว · ข่าว ${news.length} รายการ · สัญญาณ ${signalCount} รายการ · ผลตอบแทน ${outcomeCount} รายการ`,
  );
  console.log("ล้างข้อมูลทั้งหมดได้ด้วย npm run db:reset");
  closeDb();
}

main();
