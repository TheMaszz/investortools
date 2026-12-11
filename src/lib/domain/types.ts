export type SignalAction = "buy" | "hold" | "trim" | "sell";

export type ConfidenceLevel = "low" | "medium" | "high";

/** etf = ETF ตลาดกว้าง (เช่น VOO), etf_sector = ETF เฉพาะกลุ่มหรือธีม (เช่น QQQ, XLK) */
export type AssetType = "stock" | "etf" | "etf_sector";

export interface Holding {
  id: number;
  symbol: string;
  assetType: AssetType;
  shares: number;
  avgCost: number;
  currency: string;
  sector: string | null;
  account: string | null;
  openedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Quote {
  symbol: string;
  price: number;
  changePct: number;
  asOf: string;
}

/** แท่งราคารายวัน: open/high/low/close คือราคาดิบ (แสดงผล), adj* ใช้คำนวณตัวชี้วัดเท่านั้น */
export interface PriceBar {
  symbol: string;
  /** YYYY-MM-DD */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  adjOpen: number;
  adjHigh: number;
  adjLow: number;
  adjClose: number;
  volume: number;
  source: string;
}

export interface LayerScores {
  fundamentals: number;
  valuation: number;
  news: number;
  technical: number;
}

export type LayerKey = keyof LayerScores;

/** คะแนนที่อ่านกลับมา: null = ชั้นนั้นไม่มีข้อมูลหรือถูกข้าม (ไม่ใช่คะแนนต่ำ) */
export type SignalScores = { [K in LayerKey]: number | null };

/**
 * ok = ข้อมูลครบ, partial = ข้อมูลไม่ครบ, none = ควรมีแต่ไม่มีข้อมูล,
 * skipped = ไม่ใช้กับสินทรัพย์ประเภทนี้ (เช่น ETF ไม่มีงบ)
 */
export type LayerStatus = "ok" | "partial" | "none" | "skipped";

export interface LayerState {
  status: LayerStatus;
  missing: string[];
  /** คะแนนของชั้นนั้น (ไม่มี = ไม่ได้ให้คะแนน) */
  score?: number | null;
}

/** อ้างอิง filing ของ SEC ที่ตัวเลขนั้นมาจาก */
export interface FilingRef {
  accession: string;
  form: string;
  periodEnd: string;
  filed: string;
  url: string;
}

/** ที่มาของเหตุผล: ค่าที่คำนวณในโค้ด, filing, หรือข่าว (ต้องมีอย่างใดอย่างหนึ่งเสมอ) */
export type ReasonSource =
  | { type: "metric"; label: string; value: string; asOf: string | null; filing?: FilingRef }
  | { type: "filing"; filing: FilingRef }
  | { type: "news"; newsId: number; headline: string; source: string; url: string | null };

export interface SignalReason {
  kind: "entry" | "risk";
  text: string;
  source: ReasonSource;
}

export interface PortfolioGuard {
  /** สัดส่วนของ symbol นี้ในพอร์ต 0 ถึง 1 (null = ไม่ได้ถืออยู่) */
  weight: number | null;
  cap: number;
  /** คะแนนที่หักจากคะแนนรวม (0 = ไม่หัก) */
  penalty: number;
}

/** บันทึกว่าสัญญาณนี้ใช้ข้อมูลอะไร ณ วันไหน และชั้นไหนไม่ครบ */
export interface SignalData {
  version: 1;
  layers: Record<LayerKey, LayerState>;
  /** ไม่มี = สัญญาณเก่า ถือเป็น stock */
  assetType?: AssetType;
  /** ตัวกันความเสี่ยงสัดส่วนพอร์ตของ ETF: ใต้เพดานไม่หักคะแนน เกินเพดานหักจากคะแนนรวมเท่านั้น (ไม่เคยเพิ่มคะแนน) */
  portfolioGuard?: PortfolioGuard;
  /** ผลรวมน้ำหนักที่มีข้อมูลจริง 0 ถึง 1 */
  coverage: number;
  /** คะแนนรวมคำนวณจากเฉพาะชั้นที่มีข้อมูล (normalize น้ำหนักใหม่) */
  total: number;
  dataAsOf: {
    priceBarDate: string | null;
    quoteAt: string | null;
    fundamentalsPeriodEnd: string | null;
    fundamentalsAccession: string | null;
    newsLatestAt: string | null;
  };
  inputHash: string;
  reasons: SignalReason[];
}

export interface Signal {
  id: number;
  symbol: string;
  asOf: string;
  action: SignalAction;
  confidence: number;
  priceAtSignal: number | null;
  buyZoneLow: number | null;
  buyZoneHigh: number | null;
  target: number | null;
  stop: number | null;
  scores: SignalScores;
  entryReasons: string[];
  riskReasons: string[];
  summary: string | null;
  model: string | null;
  /** null = สัญญาณเก่าหรือข้อมูลตัวอย่างที่ไม่มีบันทึกที่มา */
  data: SignalData | null;
  createdAt: string;
}

export interface NewsReason {
  kind: "entry" | "risk";
  text: string;
}

export interface NewsItem {
  id: number;
  symbol: string;
  publishedAt: string;
  source: string;
  headline: string;
  summary: string | null;
  url: string | null;
  sentiment: number;
  importance: number;
  tags: string[];
  model: string | null;
  /** เหตุผลที่ AI ให้และผ่านการตรวจที่มาแล้วเท่านั้น */
  reasons: NewsReason[];
}

export interface SignalOutcome {
  signalId: number;
  horizonDays: number;
  checkedAt: string;
  price: number;
  returnPct: number;
  /** ผลตอบแทน SPY ช่วงเดียวกัน (null = ยังไม่มีข้อมูลเทียบ) */
  benchmarkReturnPct?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}

export type ImpactDirection = "positive" | "negative" | "mixed" | "neutral";

export interface NewsDigestImpact {
  symbol: string;
  direction: ImpactDirection;
  how: string;
}

export interface NewsDigestItem {
  newsId: number;
  headlineTh: string;
  whatHappened: string;
  priority: number;
  impacts: NewsDigestImpact[];
  news: Pick<NewsItem, "headline" | "source" | "url" | "publishedAt"> | null;
}

export interface NewsDigest {
  date: string;
  overview: string;
  items: NewsDigestItem[];
  model: string | null;
  createdAt: string;
}

export interface DailyBriefItem {
  kind: "signal" | "news" | "risk";
  symbol: string | null;
  text: string;
}

export interface DailyBrief {
  id: number;
  date: string;
  summary: string;
  items: DailyBriefItem[];
  createdAt: string;
}

export interface Position extends Holding {
  quote: Quote | null;
  signal: Signal | null;
  marketValue: number;
  costBasis: number;
  pnl: number;
  pnlPct: number;
  weight: number;
}

export interface SectorAllocation {
  sector: string;
  value: number;
  weight: number;
  /** กลุ่มที่มีแต่ ETF ตลาดกว้าง: เป็นแค่ป้ายกำกับ ไม่ใช่การกระจุกตัวในอุตสาหกรรม จึงไม่นับเทียบเพดานกลุ่ม */
  exemptFromSectorLimit?: boolean;
}

export interface PortfolioSummary {
  positions: Position[];
  marketValue: number;
  costBasis: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  dayChangePct: number;
  topWeight: number;
  topSymbol: string | null;
  sectors: SectorAllocation[];
}

export interface CalendarEvent {
  date: string;
  kind: "earnings" | "dividend" | "macro" | "review";
  symbol: string | null;
  title: string;
  detail: string | null;
}
