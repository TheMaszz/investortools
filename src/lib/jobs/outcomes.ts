import { BENCHMARK_SYMBOL, OUTCOME_HORIZONS } from "@/config/scoring";
import { getBarOnOrAfter, getBarOnOrBefore } from "@/lib/db/repositories/price-bars";
import { addSignalOutcome, listSignalsMissingOutcomes } from "@/lib/db/repositories/signals";
import { addDays, diffDays, toIsoDate } from "@/lib/iso-date";

/** ช่วงที่ยอมให้แท่งราคาห่างจากวันเป้าหมาย (วันหยุดตลาด) */
const MAX_BAR_GAP_DAYS = 7;

export interface OutcomeReport {
  created: number;
  /** ยังไม่ครบกำหนด */
  notDue: number;
  /** ครบกำหนดแล้วแต่ราคาของหุ้นยังไม่มี/ไม่ครบ */
  noPriceData: number;
  /** ครบกำหนดแล้วแต่ยังไม่มีราคา SPY ช่วงนั้น จึงยังไม่บันทึก (ไม่บันทึกผลที่เทียบตลาดไม่ได้) */
  noBenchmarkData: number;
  failed: number;
}

/**
 * ติดตามผลสัญญาณที่ 30 และ 90 วัน (วันปฏิทินนับจากวันที่ของแท่งราคาที่สัญญาณใช้)
 * ผลตอบแทนคำนวณจาก adjusted close ของหุ้นและ SPY ช่วงวันเดียวกัน จึงเทียบตลาดได้ตรงกัน (รวมปันผลทั้งสองฝั่ง)
 * รันซ้ำปลอดภัย: ทำเฉพาะจุดที่ยังไม่มีผล และสัญญาณหนึ่งล้มเหลวไม่กระทบตัวอื่น
 */
export function trackOutcomes(now = new Date()): OutcomeReport {
  const today = toIsoDate(now);
  const report: OutcomeReport = { created: 0, notDue: 0, noPriceData: 0, noBenchmarkData: 0, failed: 0 };

  for (const { signal, missing } of listSignalsMissingOutcomes(OUTCOME_HORIZONS)) {
    for (const horizon of missing) {
      try {
        const startDate = signal.data?.dataAsOf.priceBarDate ?? signal.asOf.slice(0, 10);
        const targetDate = addDays(startDate, horizon);
        if (today < targetDate) {
          report.notDue += 1;
          continue;
        }

        const startBar = getBarOnOrBefore(signal.symbol, startDate);
        const endBar = getBarOnOrAfter(signal.symbol, targetDate);
        if (
          !startBar ||
          !endBar ||
          diffDays(startBar.date, startDate) > MAX_BAR_GAP_DAYS ||
          diffDays(targetDate, endBar.date) > MAX_BAR_GAP_DAYS
        ) {
          report.noPriceData += 1;
          continue;
        }

        const benchStart = getBarOnOrBefore(BENCHMARK_SYMBOL, startBar.date);
        const benchEnd = getBarOnOrBefore(BENCHMARK_SYMBOL, endBar.date);
        if (
          !benchStart ||
          !benchEnd ||
          diffDays(benchStart.date, startBar.date) > 3 ||
          diffDays(benchEnd.date, endBar.date) > 3
        ) {
          report.noBenchmarkData += 1;
          continue;
        }

        addSignalOutcome({
          signalId: signal.id,
          horizonDays: horizon,
          checkedAt: now.toISOString(),
          price: endBar.close,
          returnPct: (endBar.adjClose / startBar.adjClose - 1) * 100,
          benchmarkReturnPct: (benchEnd.adjClose / benchStart.adjClose - 1) * 100,
          startDate: startBar.date,
          endDate: endBar.date,
        });
        report.created += 1;
      } catch {
        report.failed += 1;
      }
    }
  }

  return report;
}

export function summarizeOutcomes(report: OutcomeReport) {
  const parts = [`ติดตามผลสัญญาณ: บันทึกใหม่ ${report.created} · ยังไม่ครบกำหนด ${report.notDue}`];
  if (report.noPriceData > 0) parts.push(`ขาดราคาหุ้น ${report.noPriceData}`);
  if (report.noBenchmarkData > 0) parts.push(`ขาดราคา ${BENCHMARK_SYMBOL} ${report.noBenchmarkData}`);
  if (report.failed > 0) parts.push(`ล้มเหลว ${report.failed}`);
  return { status: "ok" as const, detail: parts.join(" · ") };
}
