import { z } from "zod";
import { AiResponseError } from "./types";

const bounded = (min: number, max: number) =>
  z.coerce.number().transform((value) => Math.min(max, Math.max(min, value)));

export const newsClassificationSchema = z.object({
  sentiment: bounded(-1, 1),
  importance: bounded(1, 5),
  relevance: bounded(0, 1),
  summary: z.string().min(1),
  tags: z.array(z.string()).max(8).default([]),
  /** ยังไม่ตรวจ: ต้องผ่าน validateSourcedReasons ก่อนใช้ (ทิ้งรายการที่รูปแบบผิดหรืออ้างที่มาไม่จริง) */
  reasons: z.array(z.unknown()).max(6).default([]),
});

export const thesisReviewSchema = z.object({
  thesisIntact: z.boolean(),
  confidence: bounded(0, 100),
  summary: z.string().min(1),
  entryReasons: z.array(z.string()).max(6).default([]),
  riskReasons: z.array(z.string()).max(6).default([]),
  suggestedAction: z.enum(["buy", "hold", "trim", "sell"]).nullable().catch(null),
});

export const newsDigestSchema = z.object({
  overview: z.string().min(1),
  items: z
    .array(
      z.object({
        newsId: z.coerce.number().int(),
        headlineTh: z.string().min(1),
        whatHappened: z.string().min(1),
        priority: bounded(1, 5),
        impacts: z
          .array(
            z.object({
              symbol: z.string().min(1),
              direction: z.enum(["positive", "negative", "mixed", "neutral"]).catch("neutral"),
              how: z.string().min(1),
            }),
          )
          .max(6)
          .default([]),
      }),
    )
    .max(8)
    .default([]),
});

/** โมเดลบางตัวห่อ JSON ด้วย code fence หรือคำอธิบาย ต้องดึงเฉพาะ object */
export function extractJsonObject(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new AiResponseError("AI ไม่ได้ตอบเป็น JSON object");
  }

  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new AiResponseError("แปลง JSON จาก AI ไม่สำเร็จ");
  }
}

export function parseJsonWithSchema<T>(
  text: string,
  schema: z.ZodType<T>,
): T {
  const parsed = schema.safeParse(extractJsonObject(text));
  if (!parsed.success) {
    throw new AiResponseError(`คำตอบจาก AI ไม่ตรง schema: ${parsed.error.message}`);
  }
  return parsed.data;
}
