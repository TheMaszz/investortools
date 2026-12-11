import { ArrowSquareOut, CheckCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { formatDate } from "@/lib/format";
import type { ReasonSource, Signal, SignalReason } from "@/lib/domain/types";

const linkClass =
  "inline-flex items-center gap-1 rounded-md underline underline-offset-4 hover:text-foreground focus-ring";

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={linkClass}>
      {children}
      <ArrowSquareOut size={12} aria-hidden />
    </a>
  );
}

/** ที่มาของเหตุผล: ลิงก์ข่าว เลข filing หรือค่าที่คำนวณพร้อมวันที่ของข้อมูล */
function SourceLine({ source }: { source: ReasonSource }) {
  if (source.type === "news") {
    const label = `${source.source} · ${source.headline}`;
    return (
      <span>
        ข่าว:{" "}
        {source.url ? <ExternalLink href={source.url}>{label}</ExternalLink> : `${label} (ไม่มีลิงก์ ข่าว #${source.newsId})`}
      </span>
    );
  }

  if (source.type === "filing") {
    const { filing } = source;
    return (
      <span>
        SEC {filing.form}:{" "}
        <ExternalLink href={filing.url}>
          <span className="num">{filing.accession}</span>
        </ExternalLink>
        <span className="num"> · งวดสิ้นสุด {formatDate(filing.periodEnd)}</span>
      </span>
    );
  }

  return (
    <span>
      คำนวณ: {source.label} <span className="num">{source.value}</span>
      {source.asOf ? <span className="num"> · ข้อมูล ณ {formatDate(source.asOf)}</span> : null}
      {source.filing ? (
        <>
          {" · EPS จาก "}
          <ExternalLink href={source.filing.url}>
            <span className="num">{source.filing.accession}</span>
          </ExternalLink>
        </>
      ) : null}
    </span>
  );
}

interface ReasonListProps {
  signal: Signal;
  kind: "entry" | "risk";
  emptyText: string;
}

/**
 * แสดงเหตุผลเข้า/ออกพร้อมที่มา ทุกข้อต้องมีที่มา
 * สัญญาณเก่าหรือข้อมูลตัวอย่างที่ไม่มีบันทึกที่มา จะแสดงพร้อมป้ายบอกว่าไม่มีที่มา ไม่แสดงเหมือนเป็นข้อสรุปที่ตรวจสอบแล้ว
 */
export function ReasonList({ signal, kind, emptyText }: ReasonListProps) {
  const Icon = kind === "entry" ? CheckCircle : WarningCircle;
  const tone = kind === "entry" ? "text-positive" : "text-caution";

  const sourced: SignalReason[] = signal.data ? signal.data.reasons.filter((reason) => reason.kind === kind) : [];
  const legacy = signal.data ? [] : kind === "entry" ? signal.entryReasons : signal.riskReasons;

  if (sourced.length === 0 && legacy.length === 0) {
    return <p className="body-6 text-muted-foreground">{emptyText}</p>;
  }

  return (
    <ul className="flex flex-col gap-4">
      {sourced.map((reason) => (
        <li key={`${reason.text}-${reason.source.type}`} className="flex items-start gap-3">
          <Icon size={16} weight="fill" className={`mt-0.5 shrink-0 ${tone}`} aria-hidden />
          <div className="min-w-0">
            <p className="body-6 pretty text-muted-foreground">{reason.text}</p>
            <p className="caption-5 pretty mt-1 break-words text-muted-foreground">
              <SourceLine source={reason.source} />
            </p>
          </div>
        </li>
      ))}
      {legacy.map((text) => (
        <li key={text} className="flex items-start gap-3">
          <Icon size={16} weight="fill" className={`mt-0.5 shrink-0 ${tone}`} aria-hidden />
          <div className="min-w-0">
            <p className="body-6 pretty text-muted-foreground">{text}</p>
            <p className="caption-5 mt-1 text-muted-foreground">ไม่มีที่มาอ้างอิง (ข้อมูลเก่าหรือข้อมูลตัวอย่าง)</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
