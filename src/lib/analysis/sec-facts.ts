import { z } from "zod";
import type { FilingRef } from "@/lib/domain/types";
import { diffDays } from "@/lib/iso-date";
import { filingIndexUrl, type CompanyFacts } from "@/lib/providers/sec-edgar";

/**
 * แปลง SEC companyfacts เป็นตัวเลขพื้นฐานด้วยโค้ดล้วน ไม่ใช้ AI
 * - fact เดียวกันถูกรายงานซ้ำหลาย filing → เลือกตัวที่ยื่นล่าสุด
 * - งบกระแสเงินสดและงบกำไรขาดทุนใน 10-Q เป็นตัวเลขสะสมตั้งแต่ต้นปีงบ (YTD)
 *   จึงใช้ TTM = ปีงบล่าสุด + YTD ปัจจุบัน − YTD ปีก่อน
 * - tag ของรายได้และ capex เปลี่ยนตามปี เลือกตัวที่มีข้อมูลล่าสุดที่สุด
 */

const factSchema = z.object({
  start: z.string().optional(),
  end: z.string(),
  val: z.number(),
  accn: z.string(),
  form: z.string(),
  filed: z.string(),
});

export type SecFact = z.infer<typeof factSchema>;

export const REVENUE_CONCEPTS = [
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "Revenues",
  "SalesRevenueNet",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
];
export const CAPEX_CONCEPTS = [
  "PaymentsToAcquirePropertyPlantAndEquipment",
  "PaymentsToAcquireProductiveAssets",
];
export const DEBT_CONCEPTS = ["LongTermDebt", "LongTermDebtNoncurrent"];

/** ข้อมูลงบที่เก่ากว่านี้ถือว่าไม่ทันสมัยพอจะให้คะแนน */
export const MAX_FUNDAMENTALS_AGE_DAYS = 548;

function readFacts(
  facts: CompanyFacts,
  taxonomy: string,
  concept: string,
  unit: string,
): SecFact[] {
  const raw = facts.facts[taxonomy]?.[concept]?.units[unit] ?? [];
  const byPeriod = new Map<string, SecFact>();

  for (const item of raw) {
    const parsed = factSchema.safeParse(item);
    if (!parsed.success) continue;
    const fact = parsed.data;
    const key = `${fact.start ?? ""}|${fact.end}`;
    const existing = byPeriod.get(key);
    if (!existing || fact.filed > existing.filed) byPeriod.set(key, fact);
  }

  return [...byPeriod.values()].sort((a, b) => a.end.localeCompare(b.end));
}

function pickConcept(
  facts: CompanyFacts,
  aliases: string[],
  unit: string,
): { concept: string; series: SecFact[] } | null {
  let best: { concept: string; series: SecFact[] } | null = null;
  for (const concept of aliases) {
    const series = readFacts(facts, "us-gaap", concept, unit);
    if (series.length === 0) continue;
    if (!best || series[series.length - 1].end > best.series[best.series.length - 1].end) {
      best = { concept, series };
    }
  }
  return best;
}

function durationDays(fact: SecFact): number {
  return fact.start ? diffDays(fact.start, fact.end) + 1 : 0;
}

export interface FlowAnalysis {
  /** TTM เมื่อมี YTD ครบคู่ มิฉะนั้นเท่ากับปีงบล่าสุด */
  value: number;
  basis: "ttm" | "annual";
  annualValue: number;
  annualEnd: string;
  /** การเติบโต % เทียบช่วงเดียวกันปีก่อน (null เมื่อฐานเป็นศูนย์/ลบ หรือไม่มีคู่เทียบ) */
  growthPct: number | null;
  /** facts ที่ใช้ เรียงจากใช้เป็นฐานไปล่าสุด */
  used: SecFact[];
  periodEnd: string;
}

/** วิเคราะห์ตัวเลขแบบ flow (รายได้ กำไร กระแสเงินสด) จาก facts ที่ยกเลิกซ้ำแล้ว */
export function analyzeFlow(series: SecFact[]): FlowAnalysis | null {
  const dated = series.filter((fact) => fact.start);
  const annuals = dated.filter((fact) => {
    const days = durationDays(fact);
    return days >= 340 && days <= 380;
  });
  const annual = annuals.at(-1);
  if (!annual) return null;

  const priorAnnual = annuals.find((fact) => Math.abs(diffDays(fact.end, annual.end) - 365) <= 10);

  const ytdCandidates = dated.filter(
    (fact) =>
      fact.end > annual.end &&
      durationDays(fact) < 340 &&
      Math.abs(diffDays(annual.end, fact.start!) - 1) <= 10,
  );
  const ytd = ytdCandidates.at(-1);

  let value = annual.val;
  let basis: FlowAnalysis["basis"] = "annual";
  let growthPct: number | null = null;
  const used: SecFact[] = [annual];
  let periodEnd = annual.end;

  if (ytd) {
    const priorYtd = dated.find(
      (fact) =>
        Math.abs(durationDays(fact) - durationDays(ytd)) <= 10 &&
        Math.abs(diffDays(fact.end, ytd.end) - 365) <= 10 &&
        Math.abs(diffDays(fact.start!, ytd.start!) - 365) <= 10,
    );
    if (priorYtd) {
      value = annual.val + ytd.val - priorYtd.val;
      basis = "ttm";
      used.push(ytd);
      periodEnd = ytd.end;
      if (priorYtd.val > 0) growthPct = (ytd.val / priorYtd.val - 1) * 100;
    }
  }

  if (growthPct == null && priorAnnual && priorAnnual.val > 0) {
    growthPct = (annual.val / priorAnnual.val - 1) * 100;
  }

  return {
    value,
    basis,
    annualValue: annual.val,
    annualEnd: annual.end,
    growthPct,
    used,
    periodEnd,
  };
}

function latestInstant(series: SecFact[]): SecFact | null {
  const instants = series.filter((fact) => !fact.start);
  return instants.at(-1) ?? null;
}

/** อัตราส่วนระหว่าง flow สองตัว: ใช้ TTM เมื่อฐานเดียวกัน ไม่งั้นถอยไปใช้ปีงบเดียวกัน ไม่ผสมช่วงเวลา */
function ratioPct(numerator: FlowAnalysis, denominator: FlowAnalysis): number | null {
  if (numerator.basis === denominator.basis && numerator.periodEnd === denominator.periodEnd) {
    return denominator.value > 0 ? (numerator.value / denominator.value) * 100 : null;
  }
  if (numerator.annualEnd === denominator.annualEnd && denominator.annualValue > 0) {
    return (numerator.annualValue / denominator.annualValue) * 100;
  }
  return null;
}

export type MetricRefKey =
  | "revenue"
  | "eps"
  | "grossProfit"
  | "operatingIncome"
  | "freeCashFlow"
  | "debtToEquity";

export interface SecMetrics {
  revenueGrowthPct: number | null;
  epsGrowthPct: number | null;
  grossMarginPct: number | null;
  operatingMarginPct: number | null;
  debtToEquity: number | null;
  freeCashFlowMarginPct: number | null;
  epsTtm: number | null;
  revenueTtm: number | null;
  /** ฐานของตัวเลขรายได้: ttm หรือปีงบล่าสุด */
  basis: "ttm" | "annual" | null;
  /** วันสิ้นสุดงวดล่าสุดที่ใช้ */
  periodEnd: string | null;
  latestFiling: FilingRef | null;
  refs: Partial<Record<MetricRefKey, FilingRef>>;
  concepts: { revenue: string | null; capex: string | null; debt: string | null };
  /** ตัวเลขที่ดึงจาก filing ไม่ได้ พร้อมเหตุผลสั้น ๆ */
  missing: string[];
}

function emptyMetrics(missing: string[]): SecMetrics {
  return {
    revenueGrowthPct: null,
    epsGrowthPct: null,
    grossMarginPct: null,
    operatingMarginPct: null,
    debtToEquity: null,
    freeCashFlowMarginPct: null,
    epsTtm: null,
    revenueTtm: null,
    basis: null,
    periodEnd: null,
    latestFiling: null,
    refs: {},
    concepts: { revenue: null, capex: null, debt: null },
    missing,
  };
}

function latestRef(facts: SecFact[], cik: string): FilingRef | null {
  if (facts.length === 0) return null;
  const latest = facts.reduce((a, b) => (b.filed > a.filed ? b : a));
  return {
    accession: latest.accn,
    form: latest.form,
    periodEnd: latest.end,
    filed: latest.filed,
    url: filingIndexUrl(cik, latest.accn),
  };
}

/** สกัดตัวเลขพื้นฐานจาก companyfacts ของบริษัทหนึ่ง `now` ใช้ตัดข้อมูลที่เก่าเกินไป */
export function extractSecMetrics(facts: CompanyFacts, cik: string, now: Date): SecMetrics {
  const today = now.toISOString().slice(0, 10);
  const missing: string[] = [];

  const revenueConcept = pickConcept(facts, REVENUE_CONCEPTS, "USD");
  const revenue = revenueConcept ? analyzeFlow(revenueConcept.series) : null;

  if (!revenue) return emptyMetrics(["รายได้ (ไม่พบข้อมูลรายปีใน filing)"]);

  if (diffDays(revenue.annualEnd, today) > MAX_FUNDAMENTALS_AGE_DAYS) {
    return emptyMetrics([`ข้อมูลงบล่าสุดสิ้นสุด ${revenue.annualEnd} เก่าเกินกว่าจะใช้`]);
  }

  const flow = (concepts: string[], unit = "USD") => {
    const picked = pickConcept(facts, concepts, unit);
    return picked ? { ...picked, analysis: analyzeFlow(picked.series) } : null;
  };

  const eps = flow(["EarningsPerShareDiluted"], "USD/shares");
  const gross = flow(["GrossProfit"]);
  const operating = flow(["OperatingIncomeLoss"]);
  const ocf = flow(["NetCashProvidedByUsedInOperatingActivities"]);
  const capex = flow(CAPEX_CONCEPTS);

  const grossMarginPct = gross?.analysis ? ratioPct(gross.analysis, revenue) : null;
  const operatingMarginPct = operating?.analysis ? ratioPct(operating.analysis, revenue) : null;

  let freeCashFlowMarginPct: number | null = null;
  let freeCashFlowUsed: SecFact[] = [];
  if (ocf?.analysis && capex?.analysis) {
    const o = ocf.analysis;
    const c = capex.analysis;
    const annualFcf = o.annualValue - Math.abs(c.annualValue);
    let fcf: FlowAnalysis | null = null;
    if (o.basis === c.basis && o.periodEnd === c.periodEnd) {
      fcf = { ...o, value: o.value - Math.abs(c.value), annualValue: annualFcf };
    } else if (o.annualEnd === c.annualEnd) {
      fcf = { ...o, value: annualFcf, annualValue: annualFcf, basis: "annual", periodEnd: o.annualEnd };
    }
    if (fcf) {
      freeCashFlowMarginPct = ratioPct(fcf, revenue);
      freeCashFlowUsed = [...o.used, ...c.used];
    }
  }

  const debt = pickConcept(facts, DEBT_CONCEPTS, "USD");
  const equity = pickConcept(facts, ["StockholdersEquity"], "USD");
  const debtFact = debt ? latestInstant(debt.series) : null;
  const equityFact = equity ? latestInstant(equity.series) : null;
  let debtToEquity: number | null = null;
  if (debtFact && equityFact && equityFact.val > 0) {
    debtToEquity = debtFact.val / equityFact.val;
  }

  const epsTtm = eps?.analysis?.value ?? null;
  const epsGrowthPct = eps?.analysis?.growthPct ?? null;

  if (revenue.growthPct == null) missing.push("การเติบโตของรายได้ (ไม่มีช่วงเปรียบเทียบ)");
  if (!eps?.analysis) missing.push("EPS");
  else if (epsGrowthPct == null) missing.push("การเติบโตของ EPS (ฐานเปรียบเทียบเป็นศูนย์/ลบหรือไม่มี)");
  if (grossMarginPct == null) missing.push("อัตรากำไรขั้นต้น");
  if (operatingMarginPct == null) missing.push("อัตรากำไรจากการดำเนินงาน");
  if (debtToEquity == null) missing.push("หนี้ต่อทุน");
  if (freeCashFlowMarginPct == null) missing.push("กระแสเงินสดอิสระ");

  const refs: SecMetrics["refs"] = {};
  const setRef = (key: MetricRefKey, used: SecFact[]) => {
    const ref = latestRef(used, cik);
    if (ref) refs[key] = ref;
  };
  setRef("revenue", revenue.used);
  if (eps?.analysis) setRef("eps", eps.analysis.used);
  if (gross?.analysis) setRef("grossProfit", [...gross.analysis.used, ...revenue.used]);
  if (operating?.analysis) setRef("operatingIncome", [...operating.analysis.used, ...revenue.used]);
  if (freeCashFlowMarginPct != null) setRef("freeCashFlow", [...freeCashFlowUsed, ...revenue.used]);
  if (debtToEquity != null && debtFact && equityFact) setRef("debtToEquity", [debtFact, equityFact]);

  const allUsed = [
    ...revenue.used,
    ...(eps?.analysis?.used ?? []),
    ...(debtFact ? [debtFact] : []),
    ...(equityFact ? [equityFact] : []),
  ];

  return {
    revenueGrowthPct: revenue.growthPct,
    epsGrowthPct,
    grossMarginPct,
    operatingMarginPct,
    debtToEquity,
    freeCashFlowMarginPct,
    epsTtm,
    revenueTtm: revenue.value,
    basis: revenue.basis,
    periodEnd: revenue.periodEnd,
    latestFiling: latestRef(allUsed, cik),
    refs,
    concepts: {
      revenue: revenueConcept?.concept ?? null,
      capex: capex?.concept ?? null,
      debt: debt?.concept ?? null,
    },
    missing,
  };
}

/** cache ยังไม่หมดอายุหรือไม่ (fetchedAt เป็น ISO) */
export function isFreshEnough(fetchedAt: string, now: Date, maxAgeDays: number): boolean {
  const age = diffDays(fetchedAt.slice(0, 10), now.toISOString().slice(0, 10));
  return age < maxAgeDays;
}
