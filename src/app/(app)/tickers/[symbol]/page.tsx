import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, WarningCircle, Warning } from "@phosphor-icons/react/dist/ssr";
import { DetailSkeleton } from "@/components/common/skeletons";
import { Panel } from "@/components/common/panel";
import { Delta } from "@/components/common/delta";
import { EmptyState } from "@/components/common/empty-state";
import { EventList } from "@/components/common/event-list";
import { LinkButton } from "@/components/common/link-button";
import { NewsList } from "@/components/common/news-list";
import { OutcomeChip } from "@/components/common/outcome-chip";
import { RangeBar } from "@/components/common/range-bar";
import { ConfidenceRing, SignalBadge } from "@/components/common/signal-badge";
import { PriceChart } from "@/components/ticker/price-chart";
import { ReasonList } from "@/components/ticker/reason-list";
import { ScoreBreakdown } from "@/components/ticker/score-breakdown";
import { EditHoldingButton } from "@/components/portfolio/holding-form-sheet";
import { getPosition } from "@/lib/portfolio/service";
import { latestSignalForSymbol, listSignalJournal } from "@/lib/db/repositories/signals";
import { newsForSymbol } from "@/lib/db/repositories/news";
import { quoteHistory } from "@/lib/db/repositories/quotes";
import { upcomingEvents } from "@/lib/db/repositories/calendar";
import { getBars } from "@/lib/db/repositories/price-bars";
import { smaSeries, technicalInputFromBars } from "@/lib/analysis/technicals";
import { getPriceHealth } from "@/lib/portfolio/price-data";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPct,
  formatThb,
  formatUsd,
  formatWeight,
  toneForNumber,
} from "@/lib/format";
import { getUsdThbRate } from "@/lib/fx";
import { getAppConfig } from "@/lib/settings/app-config";
import { cn } from "@/lib/utils";
import type { CSSProperties } from "react";

export const metadata = { title: "รายละเอียดหุ้น" };

const CHART_BARS = 180;

interface TickerPageProps {
  params: Promise<{ symbol: string }>;
}

function reveal(index: number): CSSProperties {
  return { "--reveal-index": index } as CSSProperties;
}

function modelLabel(model: string | null) {
  if (!model) return "คำนวณด้วยกฎของระบบ";
  if (model.startsWith("demo")) return "ข้อมูลตัวอย่าง";
  return model;
}

export default function TickerPage({ params }: TickerPageProps) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <TickerContent params={params} />
    </Suspense>
  );
}

async function TickerContent({ params }: TickerPageProps) {
  await connection();
  const { symbol: rawSymbol } = await params;
  const symbol = decodeURIComponent(rawSymbol).toUpperCase();
  const scoring = getAppConfig().scoring;

  const position = getPosition(symbol);
  const signal = position?.signal ?? latestSignalForSymbol(symbol);
  if (!position && !signal) notFound();

  const news = newsForSymbol(symbol, 6);
  const today = new Date().toISOString().slice(0, 10);
  const events = upcomingEvents(today, 12).filter(
    (event) => !event.symbol || event.symbol.toUpperCase() === symbol,
  );
  const history = listSignalJournal(6, symbol);
  const fx = position ? await getUsdThbRate() : null;

  const quotes = quoteHistory(symbol, 180);
  const bars = getBars(symbol, { limit: CHART_BARS + 50 });
  const hasBars = bars.length >= 2;
  const health = getPriceHealth([symbol])[0];

  // แสดงราคาดิบ แต่เส้นเฉลี่ยคำนวณจากชุด adjusted เท่านั้น ถ้ายังไม่มีแท่งราคาจะไม่วาดเส้นเฉลี่ยจากราคาดิบ
  const visibleBars = bars.slice(-CHART_BARS);
  const points = hasBars
    ? visibleBars.map((bar) => ({ date: bar.date, value: bar.close }))
    : quotes.map((quote) => ({ date: quote.asOf, value: quote.price }));
  const sma50 = hasBars
    ? smaSeries(technicalInputFromBars(bars).closes, 50).slice(-visibleBars.length)
    : points.map(() => null);

  const price =
    position?.quote?.price ?? quotes.at(-1)?.price ?? bars.at(-1)?.close ?? signal?.priceAtSignal ?? null;
  const changePct = position?.quote?.changePct ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <Link
          href="/portfolio"
          className="caption-1 inline-flex w-fit items-center gap-2 rounded-md text-muted-foreground transition-colors duration-300 ease-base hover:text-foreground focus-ring"
        >
          <ArrowLeft size={14} aria-hidden />
          กลับไปพอร์ต
        </Link>

        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="num heading-4">{symbol}</h1>
              {signal ? <SignalBadge action={signal.action} size="lg" /> : null}
            </div>
            <p className="body-6 mt-2 text-muted-foreground">
              {position
                ? `${position.sector ?? "ไม่ระบุกลุ่มธุรกิจ"} · ถือ ${formatNumber(position.shares, position.shares % 1 === 0 ? 0 : 2)} หุ้น`
                : "ยังไม่ได้ถือหุ้นตัวนี้"}
            </p>
          </div>

          <div className="md:text-right">
            <p className="num heading-4">{price != null ? formatUsd(price) : "—"}</p>
            {price != null ? (
              <p className="body-5 mt-1">
                <Delta value={changePct} text={`${formatPct(changePct)} วันนี้`} />
              </p>
            ) : (
              <p className="caption-2 text-muted-foreground">ยังไม่มีราคาล่าสุด</p>
            )}
          </div>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="reveal lg:col-span-8" style={reveal(0)}>
          <Panel
            title="ราคาและแผน"
            description="ลากเมาส์หรือกดลูกศรซ้ายขวาเพื่อดูราคาแต่ละวัน"
            className="h-full"
          >
            {points.length >= 2 ? (
              <PriceChart
                symbol={symbol}
                points={points}
                sma50={sma50}
                stop={signal?.stop ?? null}
                target={signal?.target ?? null}
                buyLow={signal?.buyZoneLow ?? null}
                buyHigh={signal?.buyZoneHigh ?? null}
                avgCost={position?.avgCost ?? null}
              />
            ) : (
              <p className="body-6 py-12 text-center text-muted-foreground">
                ยังไม่มีประวัติราคาของหุ้นตัวนี้ รัน npm run backfill เพื่อดึงราคาย้อนหลัง
              </p>
            )}

            {health.issues.length > 0 || hasBars ? (
              <div className="mt-4 flex flex-col gap-2">
                {health.issues.map((issue) => (
                  <p
                    key={issue.code}
                    className="caption-5 pretty flex items-start gap-2 text-caution"
                  >
                    <WarningCircle size={14} weight="fill" className="mt-0.5 shrink-0" aria-hidden />
                    {issue.message}
                  </p>
                ))}
                {hasBars ? (
                  <p className="caption-5 pretty text-muted-foreground">
                    แสดงราคาดิบ ส่วนเส้นเฉลี่ยและตัวชี้วัดคำนวณจากราคาที่ปรับปันผล/split แล้ว
                  </p>
                ) : null}
              </div>
            ) : null}

            {signal ? (
              <div className="mt-6 border-t border-border pt-6">
                <RangeBar
                  price={price}
                  stop={signal.stop}
                  target={signal.target}
                  buyLow={signal.buyZoneLow}
                  buyHigh={signal.buyZoneHigh}
                  avgCost={position?.avgCost ?? null}
                />
                <p className="caption-5 pretty mt-4 text-muted-foreground">
                  อ้างอิง ATR14 ไม่ใช่การพยากรณ์ราคา ใช้เป็นกรอบตัดสินใจและบันทึกผลย้อนหลัง
                </p>
              </div>
            ) : null}
          </Panel>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="reveal" style={reveal(1)}>
            {signal ? (
              <Panel title="สรุปจากระบบ">
                <div className="flex items-center justify-between gap-3">
                  <SignalBadge action={signal.action} size="lg" />
                  <ConfidenceRing value={signal.confidence} size={36} />
                </div>
                {signal.summary ? (
                  <p className="body-5 pretty mt-4">{signal.summary}</p>
                ) : null}
                <dl className="caption-5 mt-4 flex flex-col gap-1 border-t border-border pt-4 text-muted-foreground">
                  <div className="flex justify-between gap-3">
                    <dt>วิเคราะห์เมื่อ</dt>
                    <dd className="num text-foreground">{formatDateTime(signal.asOf)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>ที่มา</dt>
                    <dd className="text-foreground">{modelLabel(signal.model)}</dd>
                  </div>
                  {signal.data ? (
                    <>
                      <div className="flex justify-between gap-3">
                        <dt>ราคารายวัน ณ</dt>
                        <dd className="num text-foreground">
                          {signal.data.dataAsOf.priceBarDate
                            ? formatDate(signal.data.dataAsOf.priceBarDate)
                            : "ไม่มีข้อมูล"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>งบ SEC งวดสิ้นสุด</dt>
                        <dd className="num text-foreground">
                          {signal.data.dataAsOf.fundamentalsPeriodEnd
                            ? formatDate(signal.data.dataAsOf.fundamentalsPeriodEnd)
                            : "ไม่มีข้อมูล"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>ข่าวล่าสุดที่ใช้</dt>
                        <dd className="num text-foreground">
                          {signal.data.dataAsOf.newsLatestAt
                            ? formatDate(signal.data.dataAsOf.newsLatestAt)
                            : "ไม่มีข้อมูล"}
                        </dd>
                      </div>
                    </>
                  ) : null}
                </dl>
              </Panel>
            ) : (
              <EmptyState
                compact
                icon={<Warning size={22} />}
                title="ยังไม่มีสัญญาณ"
                description="มีข้อมูลพอร์ตแล้ว แต่ยังไม่มีผลวิเคราะห์ รันงานรายวันแล้วกลับมาดูอีกครั้ง"
                action={<LinkButton href="/settings">ดูวิธีรันงาน</LinkButton>}
              />
            )}
          </div>

          <div className="reveal" style={reveal(2)}>
            {position ? (
              <Panel
                title="สถานะในพอร์ต"
                action={<EditHoldingButton holding={position} />}
              >
                <dl className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="body-6 text-muted-foreground">ต้นทุนเฉลี่ย</dt>
                    <dd className="num body-5">{formatUsd(position.avgCost)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="body-6 text-muted-foreground">มูลค่า</dt>
                    <dd className="num body-5 text-right">
                      {formatUsd(position.marketValue)}
                      {fx ? (
                        <span className="caption-5 block text-muted-foreground">
                          {formatThb(position.marketValue, fx.rate)}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="body-6 text-muted-foreground">น้ำหนักในพอร์ต</dt>
                    <dd className="num body-5">{formatWeight(position.weight)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="body-6 text-muted-foreground">กำไร/ขาดทุน</dt>
                    <dd className={cn("num body-5 text-right", toneForNumber(position.pnl))}>
                      {formatUsd(position.pnl, { signed: true })} ({formatPct(position.pnlPct)})
                      {fx ? (
                        <span className="caption-5 block">
                          {formatThb(position.pnl, fx.rate, { signed: true })}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
                {position.notes ? (
                  <p className="caption-2 pretty mt-4 border-t border-border pt-4 text-muted-foreground">
                    เหตุผลที่ถือ: {position.notes}
                  </p>
                ) : null}
              </Panel>
            ) : (
              <Panel title="สถานะในพอร์ต">
                <p className="body-6 pretty text-muted-foreground">
                  ยังไม่ได้ถือหุ้นตัวนี้ สัญญาณมาจากประวัติการวิเคราะห์ล่าสุด
                </p>
                <LinkButton href="/portfolio" className="mt-4">
                  ไปที่พอร์ต
                </LinkButton>
              </Panel>
            )}
          </div>
        </div>
      </div>

      {signal ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-8">
            <div className="reveal grid gap-4 sm:grid-cols-2" style={reveal(3)}>
              <Panel title="เหตุผลเข้าและถือต่อ">
                <ReasonList signal={signal} kind="entry" emptyText="ไม่มีเหตุผลฝั่งบวกที่ชัดเจน" />
              </Panel>
              <Panel title="เหตุผลที่ควรระวัง">
                <ReasonList signal={signal} kind="risk" emptyText="ยังไม่พบความเสี่ยงเด่น" />
              </Panel>
            </div>

            <div className="reveal" style={reveal(4)}>
              <Panel
                title="คะแนนสี่ชั้น"
                description="ตัวเลขคำนวณจากข้อมูลที่เก็บไว้ ตรวจย้อนหลังได้ทุกครั้ง ปรับน้ำหนักได้ที่หน้า ตั้งค่า"
              >
                <ScoreBreakdown scores={signal.scores} data={signal.data} scoring={scoring} />
              </Panel>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="reveal" style={reveal(3)}>
              <Panel title="เหตุการณ์ที่ใกล้เข้ามา">
                {events.length > 0 ? (
                  <EventList events={events} limit={4} />
                ) : (
                  <p className="body-6 text-muted-foreground">ยังไม่มีเหตุการณ์ในปฏิทิน</p>
                )}
              </Panel>
            </div>

            <div className="reveal" style={reveal(4)}>
              <Panel
                title="สัญญาณที่ผ่านมา"
                description="ถูกทางคือราคาไปทางเดียวกับสัญญาณ"
                flush
              >
                {history.length > 0 ? (
                  <ul className="divide-y divide-border">
                    {history.map((entry) => (
                      <li key={entry.signal.id} className="px-6 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <SignalBadge action={entry.signal.action} />
                          <span className="num caption-5 text-muted-foreground">
                            {formatDate(entry.signal.asOf)}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div>
                            <p className="caption-5 text-muted-foreground">1 เดือน</p>
                            <OutcomeChip
                              action={entry.signal.action}
                              outcome={entry.outcomes.find((item) => item.horizonDays === 30)}
                            />
                          </div>
                          <div>
                            <p className="caption-5 text-muted-foreground">3 เดือน</p>
                            <OutcomeChip
                              action={entry.signal.action}
                              outcome={entry.outcomes.find((item) => item.horizonDays === 90)}
                            />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="body-6 px-6 py-6 text-muted-foreground">ยังไม่มีประวัติ</p>
                )}
              </Panel>
            </div>
          </div>
        </div>
      ) : null}

      <div className="reveal" style={reveal(5)}>
        <Panel title="ข่าวของหุ้นตัวนี้" flush>
          {news.length > 0 ? (
            <NewsList items={news} showSymbol={false} clamp={false} />
          ) : (
            <p className="body-6 px-6 py-8 text-muted-foreground">
              ยังไม่มีข่าวที่บันทึกไว้สำหรับหุ้นตัวนี้
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
