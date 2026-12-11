import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle, Warning } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/components/layout/page-header";
import { TableSkeleton } from "@/components/common/skeletons";
import { Stat, StatCell, StatStrip } from "@/components/common/stat";
import { Panel } from "@/components/common/panel";
import { EmptyState } from "@/components/common/empty-state";
import { EventList } from "@/components/common/event-list";
import { LimitBar } from "@/components/common/limit-bar";
import { AddHoldingPanel } from "@/components/portfolio/holding-form-sheet";
import { getPortfolioSummary } from "@/lib/portfolio/service";
import { upcomingEvents } from "@/lib/db/repositories/calendar";
import { getAppConfig } from "@/lib/settings/app-config";
import { ASSET_TYPE_SHORT } from "@/lib/domain/asset-type";
import { positionWeightCap } from "@/lib/scoring/score";
import { formatDate, formatPct, formatUsd, formatWeight } from "@/lib/format";

export const metadata = { title: "ความเสี่ยง" };

export default function RiskPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <RiskContent />
    </Suspense>
  );
}

async function RiskContent() {
  await connection();

  const scoring = getAppConfig().scoring;
  const portfolio = getPortfolioSummary();
  const positions = portfolio.positions;
  const today = new Date().toISOString().slice(0, 10);
  const events = upcomingEvents(today, 8);

  const overPosition = positions.filter(
    (position) => position.weight > positionWeightCap(position.assetType, scoring),
  );
  const overSector = portfolio.sectors.filter(
    (sector) =>
      !sector.exemptFromSectorLimit && sector.weight > scoring.risk.maxSectorWeight,
  );
  const topPosition = positions[0] ?? null;
  const breaches = overPosition.length + overSector.length;
  const largestSector = portfolio.sectors[0] ?? null;

  const positionScale = Math.max(
    scoring.risk.maxPositionWeight * 2,
    ...positions.map((position) =>
      Math.max(position.weight, positionWeightCap(position.assetType, scoring) * 1.3),
    ),
  );
  const sectorScale = Math.max(
    scoring.risk.maxSectorWeight * 1.5,
    ...portfolio.sectors.map((sector) => sector.weight),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="ความเสี่ยง"
        description="ดูการกระจุกตัว ปฏิทินเหตุการณ์ และกฎที่ตั้งไว้ เพื่อรู้ว่าความเสี่ยงหลักมาจากตัวไหน"
        actions={<AddHoldingPanel />}
      />

      {positions.length === 0 ? (
        <EmptyState
          title="ยังไม่มีพอร์ตให้ประเมิน"
          description="เพิ่มหุ้นอย่างน้อยหนึ่งตัวก่อน ระบบจะคำนวณน้ำหนัก การกระจุกตัว และปฏิทินที่เกี่ยวข้อง"
          action={<AddHoldingPanel label="เพิ่มหุ้นตัวแรก" />}
        />
      ) : (
        <>
          <div
            role="status"
            className="reveal flex items-start gap-3 rounded-xl border border-border bg-card p-4"
          >
            {breaches > 0 ? (
              <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-caution" aria-hidden />
            ) : (
              <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-positive" aria-hidden />
            )}
            <div>
              <p className="body-4">
                {breaches > 0
                  ? `มี ${breaches} รายการเกินเพดานที่ตั้งไว้`
                  : "ยังไม่พบการกระจุกตัวเกินเพดาน"}
              </p>
              <p className="body-6 pretty mt-1 text-muted-foreground">
                {breaches > 0 ? (
                  <>
                    {overPosition.length > 0
                      ? `รายตัวเกินเพดาน: ${overPosition
                          .map(
                            (position) =>
                              `${position.symbol} ${formatWeight(position.weight)} (เพดาน ${formatWeight(positionWeightCap(position.assetType, scoring))})`,
                          )
                          .join(", ")}. `
                      : ""}
                    {overSector.length > 0
                      ? `กลุ่มเกิน ${formatWeight(scoring.risk.maxSectorWeight)}: ${overSector
                          .map((sector) => `${sector.sector} ${formatWeight(sector.weight)}`)
                          .join(", ")}. `
                      : ""}
                    เป็นข้อมูลเตือน ไม่ใช่คำสั่งให้ขายทันที
                  </>
                ) : (
                  `ทุกสถานะอยู่ในเพดานตามประเภท และทุกกลุ่มอยู่ในกรอบ ${formatWeight(scoring.risk.maxSectorWeight)} ที่ตั้งไว้`
                )}
              </p>
            </div>
          </div>

          <StatStrip
            className="reveal grid-cols-2 lg:grid-cols-4"
          >
            <StatCell>
              <Stat
                label="หุ้นตัวใหญ่สุด"
                value={portfolio.topSymbol ?? "—"}
                tone={overPosition.length > 0 ? "caution" : "neutral"}
                hint={`${formatWeight(portfolio.topWeight)} · เพดาน ${formatWeight(positionWeightCap(topPosition?.assetType ?? "stock", scoring))}`}
              />
            </StatCell>
            <StatCell>
              <Stat
                label="กลุ่มธุรกิจใหญ่สุด"
                value={largestSector?.sector ?? "—"}
                tone={overSector.length > 0 ? "caution" : "neutral"}
                hint={
                  largestSector
                    ? `${formatWeight(largestSector.weight)} · เพดาน ${formatWeight(scoring.risk.maxSectorWeight)}`
                    : undefined
                }
              />
            </StatCell>
            <StatCell>
              <Stat
                label="รายการเกินเพดาน"
                value={`${breaches}`}
                tone={breaches > 0 ? "caution" : "positive"}
                hint={`หุ้น ${overPosition.length} · กลุ่ม ${overSector.length}`}
              />
            </StatCell>
            <StatCell>
              <Stat
                label="เหตุการณ์ถัดไป"
                value={events[0] ? formatDate(events[0].date) : "—"}
                hint={events[0]?.title ?? "ยังไม่มีในปฏิทิน"}
              />
            </StatCell>
          </StatStrip>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="reveal lg:col-span-7" style={{ "--reveal-index": 1 } as React.CSSProperties}>
              <Panel
                title="น้ำหนักรายตัว"
                description="เส้นขีดคือเพดานของแต่ละประเภทสินทรัพย์ เรียงจากมากไปน้อย"
                className="h-full"
              >
                <ul className="flex flex-col gap-6">
                  {positions.map((position) => (
                    <li key={position.id}>
                      <LimitBar
                        label={
                          <Link
                            href={`/tickers/${position.symbol}`}
                            className="num rounded-md hover:underline hover:underline-offset-4 focus-ring"
                          >
                            {position.symbol}
                          </Link>
                        }
                        sublabel={`${position.sector ?? "ไม่ระบุกลุ่ม"} · ${ASSET_TYPE_SHORT[position.assetType]}`}
                        weight={position.weight}
                        limit={positionWeightCap(position.assetType, scoring)}
                        scale={positionScale}
                        caption={`${formatUsd(position.marketValue)} · กำไร ${formatPct(position.pnlPct)}`}
                      />
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <div
              className="reveal flex flex-col gap-4 lg:col-span-5"
              style={{ "--reveal-index": 2 } as React.CSSProperties}
            >
              <Panel
                title="สัดส่วนกลุ่มธุรกิจ"
                description={`เพดานกลุ่มละ ${formatWeight(scoring.risk.maxSectorWeight)}`}
              >
                <ul className="flex flex-col gap-6">
                  {portfolio.sectors.map((sector) => (
                    <li key={sector.sector}>
                      <LimitBar
                        label={sector.sector}
                        weight={sector.weight}
                        limit={scoring.risk.maxSectorWeight}
                        scale={sectorScale}
                        caption={formatUsd(sector.value, { compact: true })}
                      />
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel title="กฎที่ใช้">
                <ul className="flex flex-col gap-3">
                  <li className="body-6 pretty text-muted-foreground">
                    หุ้นเดี่ยวไม่เกิน {formatWeight(scoring.risk.caps.stock)} · ETF ตลาดกว้างไม่เกิน{" "}
                    {formatWeight(scoring.risk.caps.etf)} · ETF เฉพาะกลุ่มไม่เกิน{" "}
                    {formatWeight(scoring.risk.caps.etf_sector)} ของมูลค่าพอร์ต
                  </li>
                  <li className="body-6 pretty text-muted-foreground">
                    กลุ่มธุรกิจเดียวไม่เกิน {formatWeight(scoring.risk.maxSectorWeight)}
                  </li>
                  <li className="body-6 pretty text-muted-foreground">
                    จุดยอมแพ้ {scoring.priceRules.atrStopMultiple} เท่าของ ATR14 จากราคาที่เข้า
                  </li>
                  <li className="body-6 pretty text-muted-foreground">
                    ถ้า thesis พัง ให้ลดก่อนรอราคากลับ
                  </li>
                </ul>
              </Panel>
            </div>
          </div>

          <div className="reveal" style={{ "--reveal-index": 3 } as React.CSSProperties}>
            <Panel
              title="ปฏิทินที่ควรจับตา"
              description="งบ ปันผล และเหตุการณ์มหภาคที่กระทบหุ้นในพอร์ต"
              flush
            >
              {events.length > 0 ? (
                <EventList events={events} flush />
              ) : (
                <p className="body-6 px-6 py-8 text-muted-foreground">
                  ยังไม่มีเหตุการณ์ในปฏิทิน ระบบจะเพิ่มเมื่อดึงปฏิทินงบจาก Finnhub
                </p>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
