import { z } from "zod";
import type { NewsReason } from "@/lib/domain/types";

/** รหัสที่มาที่ AI ต้องอ้างอิงกลับมา: ข่าวหนึ่งรายการ = news:<id> */
export function newsSourceId(id: number): string {
  return `news:${id}`;
}

const MAX_REASON_LENGTH = 300;

const reasonSchema = z.object({
  kind: z.enum(["entry", "risk"]),
  text: z.string().trim().min(1).max(MAX_REASON_LENGTH),
  sourceId: z.string().trim().min(1),
});

export interface ReasonValidation {
  valid: NewsReason[];
  /** จำนวนเหตุผลที่ถูกทิ้ง (รูปแบบผิด หรืออ้างที่มาที่ไม่มีอยู่จริง) */
  dropped: number;
}

/**
 * ตรวจเหตุผลที่ AI ส่งมา: เก็บเฉพาะที่รูปแบบถูกและ sourceId ตรงกับที่มาที่เราให้ไปจริง
 * เหตุผลที่อ้างที่มาลอย ๆ หรือที่มาที่ไม่มีในข้อมูลนำเข้าจะถูกทิ้ง ไม่แสดงให้ผู้ใช้เห็น
 */
export function validateSourcedReasons(raw: unknown[], allowedSourceIds: ReadonlySet<string>): ReasonValidation {
  const valid: NewsReason[] = [];
  const seen = new Set<string>();
  let dropped = 0;

  for (const item of raw) {
    const parsed = reasonSchema.safeParse(item);
    if (!parsed.success || !allowedSourceIds.has(parsed.data.sourceId)) {
      dropped += 1;
      continue;
    }
    const key = `${parsed.data.kind}:${parsed.data.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push({ kind: parsed.data.kind, text: parsed.data.text });
  }

  return { valid, dropped };
}
