import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/components/layout/page-header";
import { TableSkeleton } from "@/components/common/skeletons";
import { Stat, StatCell, StatStrip } from "@/components/common/stat";
import { Panel } from "@/components/common/panel";
import { EmptyState } from "@/components/common/empty-state";
import { OutcomeChip } from "@/components/common/outcome-chip";
import { SignalBadge } from "@/components/common/signal-badge";
import { LinkButton } from "@/components/common/link-button";
import {
  countSignals,
  listSignalJournal,
  listSignalsMissingOutcomes,
  listTrackRecords,
} from "@/lib/db/repositories/signals";
import { BENCHMARK_SYMBOL, CONFIDENCE_BANDS, MIN_SAMPLE_SIZE, OUTCOME_HORIZONS } from "@/config/scoring";
import { actionLabel } from "@/lib/scoring/score";
import { summarizeTrackRecord, type TrackStats } from "@/lib/scoring/track-record";
import { formatDate, formatPct, formatUsd, formatWeight } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "สมุดสัญญาณ" };

const HORIZONS = [30, 90, 180] as const;
const HORIZON_LABEL: Record<number, string> = { 30: "1 เดือน", 90: "3 เดือน" };
const KEY_HORIZON = 90;

export default function JournalPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <JournalContent />
    </Suspense>
  );
}

function SampleWarning({ stats }: { stats: TrackStats }) {
  if (stats.n === 0 || !stats.lowSample) return null;
  return (
    <span className="caption-5 inline-flex items-center gap-1 text-caution">
      <Warning size={12} weight="fill" aria-hidden />
      ตัวอย่างน้อย (น้อยกว่า {MIN_SAMPLE_SIZE}) ยังสรุปไม่ได้
    </span>
  );
}

function StatsCell({ stats }: { stats: TrackStats }) {
  if (stats.total === 0) {
    return <span className="caption-5 text-muted-foreground">ยังไม่มีผลที่ครบกำหนด</span>;
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="num body-5">
        {stats.winRate != null ? formatWeight(stats.winRate) : "—"}
        <span className="caption-5 ml-2 text-muted-foreground">
          ชนะตลาด {stats.wins}/{stats.n}
        </span>
      </span>
      {stats.directionRate != null ? (
        <span className="num caption-5 text-muted-foreground">
          ถูกทิศราคาอย่างเดียว {formatWeight(stats.directionRate)} ({stats.directionHits}/{stats.total})
        </span>
      ) : null}
      {stats.n < stats.total ? (
        <span className="caption-5 text-muted-foreground">
          {stats.total - stats.n} รายการยังไม่มีข้อมูล {BENCHMARK_SYMBOL} จึงไม่นับ
        </span>
      ) : null}
      <SampleWarning stats={stats} />
    </div>
  );
}

async function JournalContent() {
  await connection();
  const entries = listSignalJournal(40);
  const totalSignals = countSignals();
  const summary = summarizeTrackRecord(listTrackRecords(), OUTCOME_HORIZONS);
  const key = summary.overall[KEY_HORIZON];

  const pending = listSignalsMissingOutcomes(OUTCOME_HORIZONS).reduce(
    (count, item) => count + item.missing.length,
    0,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="สมุดสัญญาณ"
        description={`ทุกสัญญาณถูกบันทึกพร้อมวันที่ของข้อมูลที่ใช้ แล้วตามผลที่ 1 และ 3 เดือน โดยเทียบกับ ${BENCHMARK_SYMBOL} ช่วงเดียวกัน ระบบไม่ปรับน้ำหนักอัตโนมัติ`}
        actions={<LinkButton href="/portfolio">กลับไปพอร์ต</LinkButton>}
      />

      {totalSignals === 0 ? (
        <EmptyState
          title="ยังไม่มีประวัติสัญญาณ"
          description="เมื่อระบบสร้างสัญญาณครั้งแรก ประวัติจะถูกเก็บที่นี่พร้อมผลตอบแทนเทียบตลาดในแต่ละช่วงเวลา"
          action={<LinkButton href="/settings">ดูวิธีรันงานรายวัน</LinkButton>}
        />
      ) : (
        <>
          <StatStrip className="reveal grid-cols-2 lg:grid-cols-4">
            <StatCell>
              <Stat label="สัญญาณทั้งหมด" value={`${totalSignals}`} />
            </StatCell>
            <StatCell>
              <Stat
                label={`ชนะตลาด (${BENCHMARK_SYMBOL}) ที่ 3 เดือน`}
                value={key.winRate != null ? formatWeight(key.winRate) : "—"}
                tone="neutral"
                hint={
                  key.n > 0
                    ? `${key.wins} จาก ${key.n} สัญญาณ${key.lowSample ? ` · ตัวอย่างน้อยกว่า ${MIN_SAMPLE_SIZE} ยังสรุปไม่ได้` : ""}`
                    : "ยังไม่มีสัญญาณที่ครบ 90 วันพร้อมข้อมูลเทียบตลาด"
                }
              />
            </StatCell>
            <StatCell>
              <Stat
                label="ผลต่างจากตลาดเฉลี่ย"
                value={key.averageExcessPct != null ? formatPct(key.averageExcessPct) : "—"}
                tone={
                  key.averageExcessPct == null ? "neutral" : key.averageExcessPct >= 0 ? "positive" : "negative"
                }
                hint="ที่ 3 เดือน นับตามทิศสัญญาณ ขายที่หุ้นแพ้ตลาดนับเป็นบวก"
              />
            </StatCell>
            <StatCell>
              <Stat label="รอครบกำหนด" value={`${pending}`} hint="จุดตรวจ 1 และ 3 เดือนที่ยังไม่มีผล" />
            </StatCell>
          </StatStrip>

          <div className="reveal grid gap-4 lg:grid-cols-12" style={{ "--reveal-index": 1 } as React.CSSProperties}>
            <div className="lg:col-span-8">
              <Panel title="ประวัติสัญญาณ" description="ราคาอ้างอิงคือราคาตอนสร้างสัญญาณ ไม่ใช่ราคาปัจจุบัน" flush>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full">
                    <caption className="sr-only">ประวัติสัญญาณและผลตอบแทนหลังออกสัญญาณ</caption>
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th scope="col" className="caption-4 py-3 pr-4 pl-6 font-normal text-muted-foreground">วันที่</th>
                        <th scope="col" className="caption-4 px-4 py-3 font-normal text-muted-foreground">หุ้น</th>
                        <th scope="col" className="caption-4 px-4 py-3 font-normal text-muted-foreground">สัญญาณ</th>
                        <th scope="col" className="caption-4 px-4 py-3 text-right font-normal text-muted-foreground">ราคา</th>
                        {HORIZONS.map((horizon) => (
                          <th
                            key={horizon}
                            scope="col"
                            className="caption-4 px-4 py-3 text-left font-normal text-muted-foreground last:pr-6"
                          >
                            {horizon / 30} เดือน
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => (
                        <tr
                          key={entry.signal.id}
                          className="border-b border-border transition-colors duration-300 ease-base last:border-0 hover:bg-surface/50"
                        >
                          <td className="num caption-2 py-4 pr-4 pl-6 whitespace-nowrap text-muted-foreground">
                            {formatDate(entry.signal.asOf)}
                          </td>
                          <td className="px-4 py-4">
                            <Link
                              href={`/tickers/${entry.signal.symbol}`}
                              className="num title-4 rounded-md hover:underline hover:underline-offset-4 focus-ring"
                            >
                              {entry.signal.symbol}
                            </Link>
                          </td>
                          <td className="px-4 py-4">
                            <SignalBadge action={entry.signal.action} />
                          </td>
                          <td className="num body-6 px-4 py-4 text-right whitespace-nowrap">
                            {entry.signal.priceAtSignal != null
                              ? formatUsd(entry.signal.priceAtSignal)
                              : "—"}
                          </td>
                          {HORIZONS.map((horizon) => (
                            <td key={horizon} className="px-4 py-4 whitespace-nowrap last:pr-6">
                              <OutcomeChip
                                action={entry.signal.action}
                                outcome={entry.outcomes.find((item) => item.horizonDays === horizon)}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="divide-y divide-border md:hidden">
                  {entries.map((entry) => (
                    <li key={entry.signal.id} className="px-4 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <Link
                            href={`/tickers/${entry.signal.symbol}`}
                            className="num title-4 rounded-md focus-ring"
                          >
                            {entry.signal.symbol}
                          </Link>
                          <SignalBadge action={entry.signal.action} />
                        </div>
                        <span className="num caption-5 text-muted-foreground">
                          {formatDate(entry.signal.asOf)}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-3">
                        {HORIZONS.map((horizon) => (
                          <div key={horizon}>
                            <p className="caption-5 text-muted-foreground">{horizon / 30} เดือน</p>
                            <OutcomeChip
                              action={entry.signal.action}
                              outcome={entry.outcomes.find((item) => item.horizonDays === horizon)}
                            />
                          </div>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <div className="flex flex-col gap-4 lg:col-span-4">
              <Panel
                title="แม่นแค่ไหนแยกตามระดับความมั่นใจ"
                description={`ชนะตลาดคือชนะ ${BENCHMARK_SYMBOL} ช่วงเดียวกัน (ขาย/ลดถูกเมื่อแพ้ตลาด)`}
              >
                <ul className="flex flex-col gap-6">
                  {summary.byBand.map((band) => {
                    const range = CONFIDENCE_BANDS.find((item) => item.id === band.id);
                    return (
                      <li key={band.id}>
                        <p className="body-5">
                          ความมั่นใจ{band.label}
                          <span className="num caption-5 ml-2 text-muted-foreground">
                            {range && range.min > 0 ? `≥ ${range.min}%` : "ต่ำกว่า 65%"}
                          </span>
                        </p>
                        <div className="mt-3 flex flex-col gap-3">
                          {summary.horizons.map((horizon) => (
                            <div key={horizon}>
                              <p className="caption-5 mb-1 text-muted-foreground">
                                ที่ {HORIZON_LABEL[horizon] ?? `${horizon} วัน`}
                              </p>
                              <StatsCell stats={band.stats[horizon]} />
                            </div>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>

              <Panel title="แยกตามสัญญาณ" description="ที่ 3 เดือน เฉพาะสัญญาณที่ครบกำหนด">
                <ul className="flex flex-col gap-4">
                  {summary.byAction.map((row) => {
                    const stats = row.stats[KEY_HORIZON];
                    return (
                      <li key={row.action}>
                        <div className="flex items-center justify-between gap-3">
                          <span className="body-5">{actionLabel(row.action)}</span>
                          <span className="num caption-2 text-muted-foreground">
                            {stats.winRate != null ? (
                              <span className="text-foreground">{formatWeight(stats.winRate)}</span>
                            ) : (
                              "ยังไม่ครบ"
                            )}
                            {" · "}n={stats.n}
                          </span>
                        </div>
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-raised">
                          <div
                            className={cn(
                              "grow-x h-full rounded-full",
                              stats.winRate != null && stats.winRate >= 0.5 ? "bg-positive" : "bg-foreground",
                            )}
                            style={{ width: `${(stats.winRate ?? 0) * 100}%` }}
                          />
                        </div>
                        <div className="mt-1">
                          <SampleWarning stats={stats} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>

              <Panel title="วิธีอ่านสมุดเล่มนี้">
                <ul className="flex flex-col gap-3">
                  <li className="body-6 pretty text-muted-foreground">
                    ผลตอบแทนคำนวณจากราคาปรับปันผลและ split ของทั้งหุ้นและ {BENCHMARK_SYMBOL} ตั้งแต่วันที่ของข้อมูลที่สัญญาณใช้ ไม่รวมค่าธรรมเนียมและภาษี
                  </li>
                  <li className="body-6 pretty text-muted-foreground">
                    ตัวอย่างน้อยกว่า {MIN_SAMPLE_SIZE} รายการต่อกลุ่ม ยังสรุปไม่ได้ว่ากฎแม่น ใช้ดูแนวโน้มเท่านั้น
                  </li>
                  <li className="body-6 pretty text-muted-foreground">
                    ระบบไม่ปรับน้ำหนักให้อัตโนมัติจากผลช่วงแรก ถ้าจะปรับ src/config/scoring.ts ให้รอตัวอย่างพอและตัดสินใจเอง
                  </li>
                </ul>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
