import { createHash } from "node:crypto";
import { DEFAULT_SCORING_CONFIG, type ScoringConfig } from "@/config/scoring";
import type {
  AssetType,
  LayerStatus,
  NewsItem,
  PriceBar,
  ReasonSource,
  SignalData,
  SignalReason,
} from "@/lib/domain/types";
import type { NewSignalInput } from "@/lib/db/repositories/signals";
import { ASSET_TYPE_SHORT, isEtf as isEtfType } from "@/lib/domain/asset-type";
import { toIsoDate } from "@/lib/iso-date";
import {
  actionLabel,
  adjustConfidenceForCoverage,
  combineLayers,
  decideAction,
  buildPortfolioGuard,
  clamp,
  layerWeightsFor,
} from "@/lib/scoring/score";
import { assessPriceHealth, STALE_AFTER_WEEKDAYS } from "./price-health";
import { evaluateFundamentals, type FundamentalsInput } from "./fundamentals";
import { evaluateNewsLayer } from "./news";
import type { SecMetrics } from "./sec-facts";
import { buildSignalDraft } from "./signal";
import { evaluateTechnicalsFromBars } from "./technicals";
import { evaluateValuation } from "./valuation";

const MIN_BARS_FOR_TECHNICAL = 50;
const MAX_REASONS_PER_SIDE = 6;
const STRONG_SENTIMENT = 0.3;

export interface PipelineInput {
  symbol: string;
  now: Date;
  /** แท่งราคารายวันเรียงเก่า → ใหม่ */
  bars: PriceBar[];
  /** ราคาดิบล่าสุดจาก quote */
  quote: { price: number; asOf: string } | null;
  /** null = ไม่มีข้อมูลงบ (เช่น ETF หรือยังดึงไม่ได้) พร้อมเหตุผลใน fundamentalsUnavailable */
  fundamentals: SecMetrics | null;
  fundamentalsUnavailable?: string;
  news: NewsItem[];
  /** ไม่ระบุ = stock; ETF ข้ามชั้นพื้นฐาน/มูลค่าและใช้สัดส่วนในพอร์ตแทน */
  assetType?: AssetType;
  /** สัดส่วนของ symbol นี้ในพอร์ต 0 ถึง 1 (null/ไม่ระบุ = ไม่ได้ถืออยู่) ใช้กับ ETF */
  portfolioWeight?: number | null;
  /** น้ำหนัก เพดาน และเกณฑ์ที่ผู้ใช้ตั้งไว้ในหน้า /settings */
  config?: ScoringConfig;
}

export interface PipelineSignal {
  kind: "signal";
  signal: NewSignalInput;
  data: SignalData;
}

export interface PipelineSkip {
  kind: "skipped";
  reason: string;
  layers: SignalData["layers"];
  coverage: number;
}

export type PipelineResult = PipelineSignal | PipelineSkip;

interface LayerOutcome {
  score: number | null;
  status: LayerStatus;
  missing: string[];
}

const fmt = (value: number, digits = 2) => value.toFixed(digits);

const LAYER_ORDER = ["override", "fundamentals", "technical", "valuation", "news"];

/** คัดเหตุผลแบบเวียนทีละชั้น ไม่ให้ชั้นเดียวกินโควตาทั้งหมด (กฎ override มาก่อน) */
function selectBalanced(items: (SignalReason & { layer: string })[]): SignalReason[] {
  const queues = LAYER_ORDER.map((layer) => items.filter((item) => item.layer === layer));
  const picked: SignalReason[] = [];
  for (let round = 0; picked.length < MAX_REASONS_PER_SIDE; round += 1) {
    let any = false;
    for (const queue of queues) {
      const item = queue[round];
      if (!item) continue;
      any = true;
      if (picked.length < MAX_REASONS_PER_SIDE) {
        picked.push({ kind: item.kind, text: item.text, source: item.source });
      }
    }
    if (!any) break;
  }
  return picked;
}

/** สร้างสัญญาณของหนึ่งหุ้นจากข้อมูลที่ส่งเข้ามาล้วน ๆ (ไม่แตะฐานข้อมูล/เครือข่าย) */
export function buildSymbolSignal(input: PipelineInput): PipelineResult {
  const config = input.config ?? DEFAULT_SCORING_CONFIG;
  const symbol = input.symbol.toUpperCase();
  const today = toIsoDate(input.now);
  const { bars } = input;
  const lastBar = bars.at(-1) ?? null;
  const health = assessPriceHealth(symbol, bars, { today });
  const assetType: AssetType = input.assetType ?? "stock";
  const isEtf = isEtfType(assetType);
  // ETF ไม่ใช้งบเลย แม้จะมีตัวเลขใน cache ก็ไม่ให้ชั้นงบ/มูลค่าหรือกฎ override ของงบทำงาน
  const stockFundamentals = isEtf ? null : input.fundamentals;

  /* ---------- เทคนิค (จากชุด adjusted เท่านั้น) ---------- */
  const technical = bars.length >= MIN_BARS_FOR_TECHNICAL ? evaluateTechnicalsFromBars(bars) : null;
  const technicalLayer: LayerOutcome = (() => {
    if (!technical) {
      return {
        score: null,
        status: "none",
        missing: [
          bars.length === 0
            ? "ยังไม่มีราคาย้อนหลัง"
            : `ข้อมูลไม่พอ: มี ${bars.length} จาก ${MIN_BARS_FOR_TECHNICAL} แท่งขั้นต่ำ`,
        ],
      };
    }
    const missing = [...technical.missing];
    if ((health.staleWeekdays ?? 0) > STALE_AFTER_WEEKDAYS) {
      missing.push(`ราคาล้าหลัง ${health.staleWeekdays} วันทำการ`);
    }
    return { score: technical.score, status: missing.length > 0 ? "partial" : "ok", missing };
  })();

  /* ---------- พื้นฐาน ---------- */
  const fundamentalsInput: FundamentalsInput | null = stockFundamentals
    ? {
        revenueGrowthPct: stockFundamentals.revenueGrowthPct,
        epsGrowthPct: stockFundamentals.epsGrowthPct,
        grossMarginPct: stockFundamentals.grossMarginPct,
        operatingMarginPct: stockFundamentals.operatingMarginPct,
        debtToEquity: stockFundamentals.debtToEquity,
        freeCashFlowMarginPct: stockFundamentals.freeCashFlowMarginPct,
        earningsSurprisePct: null,
      }
    : null;
  const fundamentals = fundamentalsInput ? evaluateFundamentals(fundamentalsInput) : null;
  const fundamentalsLayer: LayerOutcome = (() => {
    if (isEtf) {
      return { score: null, status: "skipped", missing: ["ETF ไม่มีงบบริษัท จึงข้ามชั้นนี้"] };
    }
    if (!fundamentals) {
      return {
        score: null,
        status: "none",
        missing: [input.fundamentalsUnavailable ?? "ไม่มีข้อมูลงบ"],
      };
    }
    const present = 6 - fundamentals.missing.length;
    if (present === 0) return { score: null, status: "none", missing: fundamentals.missing };
    return {
      score: fundamentals.score,
      status: present >= 4 ? "ok" : "partial",
      missing: fundamentals.missing,
    };
  })();

  /* ---------- มูลค่า ---------- */
  const rawPrice = input.quote?.price ?? lastBar?.close ?? null;
  const epsTtm = stockFundamentals?.epsTtm ?? null;
  const pe = rawPrice != null && epsTtm != null && epsTtm > 0 ? rawPrice / epsTtm : null;
  const epsGrowth = stockFundamentals?.epsGrowthPct ?? null;
  const peg = pe != null && epsGrowth != null && epsGrowth > 0 ? pe / epsGrowth : null;
  const valuation = pe != null ? evaluateValuation({ pe, peg, evSales: null, peHistoryPercentile: null }) : null;
  const valuationLayer: LayerOutcome = (() => {
    if (isEtf) {
      return { score: null, status: "skipped", missing: ["ETF ไม่มี P/E ของบริษัท จึงข้ามชั้นนี้"] };
    }
    if (!valuation) {
      return {
        score: null,
        status: "none",
        missing: [
          !stockFundamentals
            ? (input.fundamentalsUnavailable ?? "ไม่มีข้อมูลงบสำหรับคำนวณ P/E")
            : epsTtm != null && epsTtm <= 0
              ? "EPS ติดลบ จึงไม่มี P/E ที่ใช้ประเมินได้"
              : "ไม่มี EPS หรือราคาสำหรับคำนวณ P/E",
        ],
      };
    }
    const missing = ["EV/Sales (ยังไม่คำนวณ)", "P/E เทียบประวัติตัวเอง (ยังไม่คำนวณ)"];
    if (peg == null) missing.unshift("PEG (EPS ไม่เติบโตหรือไม่มีฐานเปรียบเทียบ)");
    return { score: valuation.score, status: peg != null ? "ok" : "partial", missing };
  })();

  /* ---------- ข่าว ---------- */
  const newsLayerResult = evaluateNewsLayer(input.news, input.now);
  const newsLayer: LayerOutcome = {
    score: newsLayerResult.score,
    status: newsLayerResult.status,
    missing: newsLayerResult.missing,
  };

  const state = (layer: LayerOutcome) => ({
    status: layer.status,
    missing: layer.missing,
    score: layer.score,
  });
  const layers: SignalData["layers"] = {
    fundamentals: state(fundamentalsLayer),
    valuation: state(valuationLayer),
    news: state(newsLayer),
    technical: state(technicalLayer),
  };

  const combined = combineLayers(
    {
      fundamentals: fundamentalsLayer,
      valuation: valuationLayer,
      news: newsLayer,
      technical: technicalLayer,
    },
    layerWeightsFor(assetType, config),
  );
  if (!combined || combined.coverage < config.minSignalCoverage) {
    const coverage = combined?.coverage ?? 0;
    return {
      kind: "skipped",
      reason: `ข้อมูลไม่พอออกสัญญาณ: ใช้ได้ ${Math.round(coverage * 100)}% ของน้ำหนัก (ต่ำสุด ${Math.round(config.minSignalCoverage * 100)}%)`,
      layers,
      coverage,
    };
  }

  /* ---------- ตัวกันความเสี่ยงสัดส่วนพอร์ต (เฉพาะ ETF) ----------
     ใต้เพดานไม่หักคะแนน เกินเพดานหักจากคะแนนรวมเท่านั้น จึงไม่เคยดันสัญญาณขึ้น */
  const portfolioGuard = isEtf
    ? buildPortfolioGuard(assetType, input.portfolioWeight ?? null, config)
    : null;
  const total = Math.round(clamp(combined.total - (portfolioGuard?.penalty ?? 0)) * 10) / 10;

  // ส่งเฉพาะคะแนนที่ใช้จริง: ชั้นที่ไม่มีข้อมูลหรือถูกข้ามเป็น null จึงไม่กระตุ้นกฎ override
  const decision = decideAction(total, combined.scored, config.thresholds);
  const confidence = adjustConfidenceForCoverage(decision.confidence, combined.coverage);

  const draft = buildSignalDraft({
    symbol,
    price: rawPrice,
    atr14: technical?.atr14 ?? null,
    scores: combined.scores,
    valuationStretched: valuationLayer.score != null && valuationLayer.score < 35,
    total,
    decision: { ...decision, confidence },
    priceRules: config.priceRules,
  });

  /* ---------- เหตุผลพร้อมที่มา ---------- */
  const reasons: (SignalReason & { layer: string })[] = [];
  let currentLayer = "override";
  const push = (kind: SignalReason["kind"], text: string, source: ReasonSource) => {
    reasons.push({ kind, text, source, layer: currentLayer });
  };
  const kindOf = (tone: "positive" | "negative" | "neutral") =>
    tone === "positive" ? "entry" : tone === "negative" ? "risk" : null;

  currentLayer = "technical";
  if (technical && technicalLayer.status !== "none") {
    const asOf = lastBar?.date ?? null;
    const sources: Record<string, ReasonSource> = {
      price_vs_sma50: {
        type: "metric",
        label: "ราคาปรับแล้ว เทียบ SMA50",
        value: `${fmt(technical.price ?? 0)} เทียบ ${fmt(technical.sma50 ?? 0)}`,
        asOf,
      },
      price_vs_sma200: {
        type: "metric",
        label: "ราคาปรับแล้ว เทียบ SMA200",
        value: `${fmt(technical.price ?? 0)} เทียบ ${fmt(technical.sma200 ?? 0)}`,
        asOf,
      },
      sma_cross: {
        type: "metric",
        label: "SMA50 เทียบ SMA200",
        value: `${fmt(technical.sma50 ?? 0)} เทียบ ${fmt(technical.sma200 ?? 0)}`,
        asOf,
      },
      rsi: { type: "metric", label: "RSI14", value: fmt(technical.rsi14 ?? 0, 1), asOf },
    };
    for (const finding of technical.findings) {
      const kind = kindOf(finding.tone);
      const source = sources[finding.key];
      if (kind && source) push(kind, finding.text, source);
    }
  }

  currentLayer = "fundamentals";
  if (fundamentals && fundamentalsLayer.status !== "none" && stockFundamentals) {
    const refs = stockFundamentals.refs;
    const refFor: Record<string, keyof typeof refs> = {
      revenueGrowth: "revenue",
      epsGrowth: "eps",
      grossMargin: "grossProfit",
      operatingMargin: "operatingIncome",
      debtToEquity: "debtToEquity",
      freeCashFlow: "freeCashFlow",
    };
    for (const finding of fundamentals.findings) {
      const kind = kindOf(finding.tone);
      const ref = refs[refFor[finding.key]];
      // ไม่มีเลข filing ให้อ้างอิง = ไม่แสดงเป็นเหตุผล
      if (kind && ref) push(kind, finding.text, { type: "filing", filing: ref });
    }
  }

  currentLayer = "valuation";
  if (valuation && valuationLayer.status !== "none" && pe != null && epsTtm != null) {
    const filing = stockFundamentals?.refs.eps;
    const asOf = input.quote?.asOf.slice(0, 10) ?? lastBar?.date ?? null;
    for (const finding of valuation.findings) {
      const kind = kindOf(finding.tone);
      if (!kind) continue;
      if (finding.key === "pe") {
        push(kind, finding.text, {
          type: "metric",
          label: "P/E = ราคา ÷ EPS TTM",
          value: `${fmt(rawPrice ?? 0)} ÷ ${fmt(epsTtm)} = ${fmt(pe, 1)}`,
          asOf,
          filing,
        });
      } else if (finding.key === "peg" && peg != null) {
        push(kind, finding.text, {
          type: "metric",
          label: "PEG = P/E ÷ การเติบโต EPS (%)",
          value: `${fmt(pe, 1)} ÷ ${fmt(epsGrowth ?? 0, 1)} = ${fmt(peg)}`,
          asOf,
          filing,
        });
      }
    }
  }

  currentLayer = "override";
  if (portfolioGuard && portfolioGuard.weight != null && portfolioGuard.penalty > 0) {
    push(
      "risk",
      `สัดส่วนในพอร์ตเกินเพดาน ${ASSET_TYPE_SHORT[assetType]} ${fmt(portfolioGuard.cap * 100, 0)}% จึงหักคะแนนรวม ${fmt(portfolioGuard.penalty, 1)}`,
      {
        type: "metric",
        label: "สัดส่วนในพอร์ตเทียบเพดาน",
        value: `${fmt(portfolioGuard.weight * 100, 1)}% เทียบเพดาน ${fmt(portfolioGuard.cap * 100, 0)}%`,
        asOf: today,
      },
    );
  }
  currentLayer = "news";
  if (newsLayerResult.status !== "none") {
    let newsReasons = 0;
    for (const { item } of newsLayerResult.used) {
      if (newsReasons >= 3 || Math.abs(item.sentiment) < STRONG_SENTIMENT) continue;
      const source: ReasonSource = {
        type: "news",
        newsId: item.id,
        headline: item.headline,
        source: item.source,
        url: item.url,
      };
      const defaultKind = item.sentiment > 0 ? "entry" : "risk";
      // ใช้เหตุผลที่ AI ให้และผ่านการตรวจที่มาแล้ว ถ้าไม่มีก็ใช้ข้อมูลของข่าวเอง (ไม่ใช่ข้อความ AI)
      const validated = item.reasons.slice(0, 2);
      if (validated.length > 0) {
        for (const reason of validated) push(reason.kind, reason.text, source);
      } else {
        push(defaultKind, item.summary?.trim() ? item.summary.trim() : item.headline, source);
      }
      newsReasons += 1;
    }
  }

  // กฎ override ทั้งสองข้อมาจากคะแนนชั้นพื้นฐาน จึงอ้างคะแนนและ filing ที่ใช้
  currentLayer = "override";
  if (decision.reason && fundamentalsLayer.score != null) {
    push("risk", decision.reason, {
      type: "metric",
      label: "คะแนนพื้นฐาน",
      value: `${fundamentalsLayer.score}/100`,
      asOf: stockFundamentals?.periodEnd ?? null,
      filing: stockFundamentals?.latestFiling ?? undefined,
    });
  }

  const entryReasons = selectBalanced(reasons.filter((reason) => reason.kind === "entry"));
  const riskReasons = selectBalanced(reasons.filter((reason) => reason.kind === "risk"));

  const inputHash = createHash("sha1")
    .update(
      JSON.stringify({
        today,
        bars: [bars.length, lastBar?.date ?? null, lastBar?.adjClose ?? null],
        price: rawPrice,
        fundamentals: [
          stockFundamentals?.latestFiling?.accession ?? null,
          stockFundamentals?.periodEnd ?? null,
        ],
        news: input.news.map((item) => [item.id, item.model != null]),
        ...(portfolioGuard ? { etf: [assetType, portfolioGuard.weight == null ? null : Math.round(portfolioGuard.weight * 1000)] } : {}),
      }),
    )
    .digest("hex");

  const newsLatest = input.news.reduce<string | null>(
    (latest, item) => (latest == null || item.publishedAt > latest ? item.publishedAt : latest),
    null,
  );

  const data: SignalData = {
    version: 1,
    layers,
    assetType,
    ...(portfolioGuard ? { portfolioGuard } : {}),
    coverage: combined.coverage,
    total,
    dataAsOf: {
      priceBarDate: lastBar?.date ?? null,
      quoteAt: input.quote?.asOf ?? null,
      fundamentalsPeriodEnd: stockFundamentals?.periodEnd ?? null,
      fundamentalsAccession: stockFundamentals?.latestFiling?.accession ?? null,
      newsLatestAt: newsLatest,
    },
    inputHash,
    reasons: [...entryReasons, ...riskReasons],
  };

  const signal: NewSignalInput = {
    symbol,
    asOf: input.now.toISOString(),
    action: draft.action,
    confidence: draft.confidence,
    priceAtSignal: rawPrice,
    buyZoneLow: draft.buyZoneLow,
    buyZoneHigh: draft.buyZoneHigh,
    target: draft.target,
    stop: draft.stop,
    scores: {
      fundamentals: fundamentalsLayer.score ?? 50,
      valuation: valuationLayer.score ?? 50,
      news: newsLayer.score ?? 50,
      technical: technicalLayer.score ?? 50,
    },
    entryReasons: entryReasons.map((reason) => reason.text),
    riskReasons: riskReasons.map((reason) => reason.text),
    summary: `${actionLabel(draft.action)} · คะแนนรวม ${fmt(total, 1)} จากข้อมูล ${Math.round(combined.coverage * 100)}% ของน้ำหนัก${isEtf ? " · ETF ข้ามชั้นพื้นฐานและมูลค่า" : ""}`,
    model: null,
    data,
  };

  return { kind: "signal", signal, data };
}
