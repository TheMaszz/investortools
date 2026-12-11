import type { ImpactDirection, LayerScores, SignalAction } from "@/lib/domain/types";
import type { AiProviderId } from "@/lib/env";

export interface NewsInput {
  /** รหัสที่มาที่ AI ต้องอ้างอิงกลับ เช่น news:123 */
  sourceId: string;
  symbol: string;
  headline: string;
  summary?: string | null;
  source: string;
  publishedAt: string;
}

export interface NewsClassification {
  sentiment: number;
  importance: number;
  relevance: number;
  summary: string;
  tags: string[];
  /** เหตุผลดิบจาก AI ยังไม่ตรวจที่มา */
  reasons: unknown[];
}

export interface ThesisInput {
  symbol: string;
  price: number | null;
  scores: LayerScores;
  fundamentalsSummary: string;
  newsSummary: string;
  riskFlags: string[];
}

export interface ThesisReview {
  thesisIntact: boolean;
  confidence: number;
  summary: string;
  entryReasons: string[];
  riskReasons: string[];
  suggestedAction: SignalAction | null;
}

/**
 * ข้อมูลที่ส่งให้ AI provider (รวมคลาวด์) ต้องเป็น ticker และข้อความสาธารณะเท่านั้น
 * ห้ามมีจำนวนหุ้น ต้นทุน มูลค่า หรือน้ำหนักในพอร์ต
 */
export interface NewsDigestInput {
  holdings: { symbol: string }[];
  news: {
    id: number;
    symbol: string;
    source: string;
    publishedAt: string;
    headline: string;
    summary: string | null;
  }[];
}

export interface NewsDigestResult {
  overview: string;
  items: {
    newsId: number;
    headlineTh: string;
    whatHappened: string;
    priority: number;
    impacts: { symbol: string; direction: ImpactDirection; how: string }[];
  }[];
}

export interface AiProvider {
  id: AiProviderId;
  model: string;
  isConfigured: () => boolean;
  classifyNews: (input: NewsInput) => Promise<NewsClassification>;
  reviewThesis: (input: ThesisInput) => Promise<ThesisReview>;
  digestNews: (input: NewsDigestInput) => Promise<NewsDigestResult>;
}

export class AiNotConfiguredError extends Error {
  constructor(providerId: AiProviderId) {
    super(`ยังไม่ได้ตั้งค่า AI provider "${providerId}" ตรวจสอบ environment variable`);
    this.name = "AiNotConfiguredError";
  }
}

export class AiResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiResponseError";
  }
}
