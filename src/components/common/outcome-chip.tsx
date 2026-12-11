import { CheckCircle, XCircle } from "@phosphor-icons/react/dist/ssr";
import { formatPct } from "@/lib/format";
import { isHit } from "@/lib/scoring/outcome";
import { isBeatMarket } from "@/lib/scoring/track-record";
import type { SignalAction, SignalOutcome } from "@/lib/domain/types";

/**
 * ผลตอบแทนหลังจุดตรวจ และสัญญาณชนะตลาด (SPY) หรือไม่
 * ผลเก่าที่ไม่มีข้อมูล SPY จะตัดสินแค่ทิศราคา และบอกไว้ชัดเจน
 */
export function OutcomeChip({
  action,
  outcome,
}: {
  action: SignalAction;
  outcome: SignalOutcome | undefined;
}) {
  if (!outcome) {
    return <span className="caption-5 text-muted-foreground">รอครบกำหนด</span>;
  }

  const benchmark = outcome.benchmarkReturnPct ?? null;
  const hasBenchmark = benchmark != null;
  const hit = hasBenchmark
    ? isBeatMarket(action, outcome.returnPct, benchmark)
    : isHit(action, outcome.returnPct);
  const Icon = hit ? CheckCircle : XCircle;
  const label = hasBenchmark
    ? hit
      ? "สัญญาณถูก: เทียบ SPY ช่วงเดียวกัน"
      : "สัญญาณพลาด: เทียบ SPY ช่วงเดียวกัน"
    : hit
      ? "ถูกทิศราคา (ไม่มีข้อมูล SPY เทียบ)"
      : "พลาดทิศราคา (ไม่มีข้อมูล SPY เทียบ)";

  return (
    <span className="inline-flex flex-col gap-0.5" title={label}>
      <span className="inline-flex items-center gap-1">
        <Icon
          size={14}
          weight="fill"
          className={hit ? "text-positive" : "text-negative"}
          aria-label={hit ? "ถูก" : "พลาด"}
        />
        <span className="num caption-2">{formatPct(outcome.returnPct)}</span>
      </span>
      <span className="num caption-5 text-muted-foreground">
        {hasBenchmark
          ? `${formatPct(outcome.returnPct - benchmark)} เทียบ SPY`
          : "ไม่มี SPY เทียบ"}
      </span>
    </span>
  );
}
