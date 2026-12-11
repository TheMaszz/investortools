import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ChartLineUp, Info, Warning } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/components/layout/page-header";
import { DashboardSkeleton } from "@/components/common/skeletons";
import { Panel } from "@/components/common/panel";
import { EmptyState } from "@/components/common/empty-state";
import { AllocationBar } from "@/components/common/allocation-bar";
import { EventList } from "@/components/common/event-list";
import { NewsList } from "@/components/common/news-list";
import { LinkButton, TextLink } from "@/components/common/link-button";
import { ActionQueue } from "@/components/dashboard/action-queue";
import { LevelsBoard } from "@/components/dashboard/levels-board";
import { PortfolioHero } from "@/components/dashboard/portfolio-hero";
import { AddHoldingPanel } from "@/components/portfolio/holding-form-sheet";
import { getPortfolioSummary, getPortfolioValueSeries } from "@/lib/portfolio/service";
import { latestBrief } from "@/lib/db/repositories/briefs";
import { latestNews } from "@/lib/db/repositories/news";
import { upcomingEvents } from "@/lib/db/repositories/calendar";
import { getAppConfig } from "@/lib/settings/app-config";
import { positionWeightCap } from "@/lib/scoring/score";
import { formatDate, formatFullDate, formatWeight } from "@/lib/format";
import { getUsdThbRate } from "@/lib/fx";
import { FxNote } from "@/components/common/fx-note";
import type { CSSProperties } from "react";

export const metadata = { title: "ภาพรวม" };

const BRIEF_KIND_LABEL = { signal: "สัญญาณ", news: "ข่าว", risk: "ความเสี่ยง" } as const;

function reveal(index: number): CSSProperties {
  return { "--reveal-index": index } as CSSProperties;
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}

async function OverviewContent() {
  await connection();

  const appConfig = getAppConfig();
  const scoring = appConfig.scoring;
  const portfolio = getPortfolioSummary();
  const positions = portfolio.positions;
  const today = new Date();

  if (positions.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader
          title="เริ่มจากหุ้นตัวแรกของคุณ"
          description="เพิ่มหุ้นที่ถืออยู่ ระบบจะคำนวณมูลค่า น้ำหนัก และรอสัญญาณจากงบ ข่าว และราคาให้ในที่เดียว"
          hero
        />
        <EmptyState
          icon={<ChartLineUp size={22} />}
          title="ยังไม่มีหุ้นในพอร์ต"
          description="กรอกสัญลักษณ์ จำนวนหุ้น และต้นทุนเฉลี่ยจาก Webull ใช้เวลาประมาณหนึ่งนาที จากนั้นภาพรวมจะเริ่มมีข้อมูลให้ดู"
          action={<AddHoldingPanel />}
        />
        <ol className="grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "ใส่พอร์ต",
              body: "จำนวนหุ้นและต้นทุนจริง เพื่อให้กำไรขาดทุนตรงกับที่เห็นใน Webull",
            },
            {
              title: "ให้ระบบอ่านข้อมูล",
              body: "งบจาก SEC ข่าวจาก Finnhub และราคา แยกเป็นสี่ชั้นการวิเคราะห์",
            },
            {
              title: "คุณเป็นคนตัดสินใจ",
              body: "ได้สัญญาณพร้อมเหตุผล โซนซื้อ เป้าหมาย และจุดยอมแพ้ ไม่ใช่คำสั่งซื้อขาย",
            },
          ].map((step, index) => (
            <li
              key={step.title}
              className="reveal rounded-2xl border border-border bg-card p-6"
              style={reveal(index)}
            >
              <span className="num caption-3 text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="title-3 mt-2">{step.title}</p>
              <p className="body-6 pretty mt-1 text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const brief = latestBrief();
  const symbols = positions.map((position) => position.symbol);
  const news = latestNews(symbols, 4);
  const events = upcomingEvents(today.toISOString().slice(0, 10), 4);
  const series = getPortfolioValueSeries(180);
  const isDemo = appConfig.demoData;
  const fx = await getUsdThbRate();

  const topSector = portfolio.sectors[0] ?? null;
  const sectorOver =
    topSector != null &&
    !topSector.exemptFromSectorLimit &&
    topSector.weight > scoring.risk.maxSectorWeight;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="ภาพรวมพอร์ต"
        description={`${formatFullDate(today.toISOString())} · ถือ ${positions.length} หุ้น ใน ${portfolio.sectors.length} กลุ่มธุรกิจ`}
        actions={
          <>
            <LinkButton href="/morning">สรุปเช้า</LinkButton>
            <AddHoldingPanel />
          </>
        }
      />

      {isDemo ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="body-5 flex items-center gap-2 text-caution">
            <Info size={16} weight="fill" aria-hidden />
            กำลังแสดงข้อมูลตัวอย่าง ไม่ใช่ข้อมูลจริงของพอร์ตคุณ
          </p>
          <p className="caption-2 text-muted-foreground">
            ล้างข้อมูลตัวอย่างและเริ่มใช้ข้อมูลจริงได้ที่{" "}
            <Link
              href="/settings"
              className="rounded-sm text-foreground underline underline-offset-4 focus-ring"
            >
              หน้าตั้งค่า
            </Link>
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="reveal lg:col-span-8" style={reveal(0)}>
          <PortfolioHero
            value={portfolio.marketValue}
            costBasis={portfolio.costBasis}
            pnl={portfolio.pnl}
            pnlPct={portfolio.pnlPct}
            dayChange={portfolio.dayChange}
            dayChangePct={portfolio.dayChangePct}
            positionCount={positions.length}
            sectorCount={portfolio.sectors.length}
            points={series}
            thbRate={fx?.rate ?? null}
          />
        </div>
        <div className="reveal lg:col-span-4" style={reveal(1)}>
          <ActionQueue positions={positions} />
        </div>
      </div>

      <FxNote fx={fx} className="-mt-2" />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="reveal" style={reveal(2)}>
            <LevelsBoard positions={positions} />
          </div>

          <div className="reveal" style={reveal(3)}>
            <Panel
              title="ข่าวที่เกี่ยวกับหุ้นของคุณ"
              description="เรียงตามความสำคัญที่ระบบให้ ไม่ใช่ตามเวลา"
              action={<TextLink href="/morning">สรุปเช้า</TextLink>}
              flush
            >
              {news.length > 0 ? (
                <NewsList items={news} />
              ) : (
                <p className="body-6 px-6 py-8 text-muted-foreground">
                  ยังไม่มีข่าวที่ถูกวิเคราะห์ เพิ่ม FINNHUB_API_KEY แล้วรันงานรายวันเพื่อดึงข่าว
                </p>
              )}
            </Panel>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="reveal" style={reveal(2)}>
            <Panel
              title="สรุปเช้า"
              description={brief ? `ข้อมูลวันที่ ${formatDate(brief.date)}` : undefined}
              action={<TextLink href="/morning">อ่านทั้งหมด</TextLink>}
            >
              {brief ? (
                <>
                  <p className="body-5 pretty">{brief.summary}</p>
                  <ul className="mt-4 flex flex-col gap-3">
                    {brief.items.slice(0, 3).map((item, index) => (
                      <li key={`${item.text}-${index}`}>
                        <p className="caption-4 text-muted-foreground">
                          {BRIEF_KIND_LABEL[item.kind]}
                          {item.symbol ? ` · ${item.symbol}` : ""}
                        </p>
                        <p className="caption-2 pretty mt-1 text-foreground/80">{item.text}</p>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="flex flex-col items-start gap-3">
                  <p className="body-6 pretty text-muted-foreground">
                    ยังไม่มีสรุปเช้า รันงานรายวันเพื่อให้ระบบเริ่มเก็บข้อมูล
                  </p>
                  <LinkButton href="/settings">ดูวิธีรันงาน</LinkButton>
                </div>
              )}
            </Panel>
          </div>

          <div className="reveal" style={reveal(3)}>
            <Panel
              title="สัดส่วนพอร์ต"
              description={`เพดานหุ้นเดี่ยว ${formatWeight(scoring.risk.caps.stock)} · ETF ตลาดกว้าง ${formatWeight(scoring.risk.caps.etf)} · กลุ่ม ${formatWeight(scoring.risk.maxSectorWeight)}`}
              action={<TextLink href="/risk">ความเสี่ยง</TextLink>}
            >
              <AllocationBar
                limit={scoring.risk.maxPositionWeight}
                items={positions.map((position) => ({
                  label: position.symbol,
                  weight: position.weight,
                  limit: positionWeightCap(position.assetType, scoring),
                }))}
              />
              {topSector ? (
                <p className="caption-2 mt-4 flex items-center gap-2 border-t border-border pt-4 text-muted-foreground">
                  {sectorOver ? (
                    <Warning size={14} weight="fill" className="shrink-0 text-caution" aria-hidden />
                  ) : null}
                  <span>
                    กลุ่มใหญ่สุด {topSector.sector}{" "}
                    <span className={sectorOver ? "num text-caution" : "num text-foreground"}>
                      {formatWeight(topSector.weight)}
                    </span>
                  </span>
                </p>
              ) : null}
            </Panel>
          </div>

          <div className="reveal" style={reveal(4)}>
            <Panel
              title="เหตุการณ์ที่ใกล้เข้ามา"
              action={<TextLink href="/risk">ปฏิทิน</TextLink>}
            >
              {events.length > 0 ? (
                <EventList events={events} />
              ) : (
                <p className="body-6 text-muted-foreground">ยังไม่มีเหตุการณ์ในปฏิทิน</p>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
