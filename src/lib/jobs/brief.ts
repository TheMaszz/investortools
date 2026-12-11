import type { DailyBriefItem } from "@/lib/domain/types";
import { actionLabel } from "@/lib/scoring/score";
import type { SymbolSignalResult } from "./signals";

export interface BriefDraft {
  summary: string;
  items: DailyBriefItem[];
}

/**
 * สรุปเช้าจากสัญญาณที่เปลี่ยนจากครั้งก่อน (ระดับสัญญาณเปลี่ยน หรือเป็นสัญญาณแรกของหุ้นตัวนั้น)
 * ตัวที่ไม่มีสัญญาณเพราะข้อมูลไม่พอแสดงเป็นรายการเตือนแยก ไม่เงียบหาย
 */
export function buildBriefFromSignals(results: SymbolSignalResult[]): BriefDraft {
  const items: DailyBriefItem[] = [];
  let changed = 0;

  for (const result of results) {
    if (result.status === "failed" || result.status === "skipped" || !result.action) continue;

    if (result.previousAction == null) {
      changed += 1;
      items.push({
        kind: "signal",
        symbol: result.symbol,
        text: `สัญญาณแรก: ${actionLabel(result.action)} · ความมั่นใจ ${result.confidence}%`,
      });
    } else if (result.previousAction !== result.action) {
      changed += 1;
      items.push({
        kind: "signal",
        symbol: result.symbol,
        text: `${actionLabel(result.previousAction)} → ${actionLabel(result.action)} · ความมั่นใจ ${result.confidence}%${
          result.previousConfidence != null ? ` (เดิม ${result.previousConfidence}%)` : ""
        }`,
      });
    }
  }

  for (const result of results) {
    if (result.status === "skipped") {
      items.push({
        kind: "risk",
        symbol: result.symbol,
        text: `ไม่ออกสัญญาณ: ${result.reason ?? "ข้อมูลไม่พอ"}`,
      });
    }
  }

  const total = results.filter((result) => result.action).length;
  const summary =
    changed > 0
      ? `มี ${changed} สัญญาณที่เปลี่ยนจากครั้งก่อน (จาก ${total} ตัวที่มีสัญญาณ)`
      : total > 0
        ? `ไม่มีสัญญาณที่เปลี่ยนจากครั้งก่อน (${total} ตัวคงเดิม)`
        : "วันนี้ยังไม่มีสัญญาณเพราะข้อมูลไม่พอ";

  return { summary, items };
}
