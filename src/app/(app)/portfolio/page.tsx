import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { TableSkeleton } from "@/components/common/skeletons";
import { Stat, StatCell, StatStrip } from "@/components/common/stat";
import { Panel } from "@/components/common/panel";
import { EmptyState } from "@/components/common/empty-state";
import { AllocationBar } from "@/components/common/allocation-bar";
import { Delta } from "@/components/common/delta";
import { AddHoldingPanel } from "@/components/portfolio/holding-form-sheet";
import { HoldingsTable } from "@/components/portfolio/holdings-table";
import { getPortfolioSummary } from "@/lib/portfolio/service";
import { quoteHistory } from "@/lib/db/repositories/quotes";
import { getAppConfig } from "@/lib/settings/app-config";
import { FxNote } from "@/components/common/fx-note";
import { formatPct, formatThb, formatUsd, formatWeight } from "@/lib/format";
import { getUsdThbRate } from "@/lib/fx";

export const metadata = { title: "พอร์ต" };

export default function PortfolioPage() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <PortfolioContent />
    </Suspense>
  );
}

async function PortfolioContent() {
  await connection();
  const scoring = getAppConfig().scoring;
  const portfolio = getPortfolioSummary();
  const positions = portfolio.positions;
  const fx = await getUsdThbRate();

  const history: Record<string, number[]> = {};
  for (const position of positions) {
    history[position.symbol] = quoteHistory(position.symbol, 30).map((quote) => quote.price);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="พอร์ต"
        description="ข้อมูลมาจากที่คุณกรอกเอง ยังไม่ซิงก์กับ Webull แก้ไขได้ทุกครั้งที่ซื้อหรือขาย"
        actions={<AddHoldingPanel />}
      />

      {positions.length === 0 ? (
        <EmptyState
          title="ยังไม่มีรายการในพอร์ต"
          description="เพิ่มหุ้นที่ถืออยู่เพื่อให้ระบบคำนวณน้ำหนัก กำไรขาดทุน และความเสี่ยง ข้อมูลอยู่เฉพาะในเครื่องของคุณ"
          action={<AddHoldingPanel label="เพิ่มหุ้นตัวแรก" />}
        />
      ) : (
        <>
          <StatStrip className="reveal grid-cols-2 lg:grid-cols-4">
            <StatCell>
              <Stat
                label="มูลค่าตลาด"
                value={formatUsd(portfolio.marketValue)}
                hint={fx ? formatThb(portfolio.marketValue, fx.rate) : undefined}
              />
            </StatCell>
            <StatCell>
              <Stat
                label="ต้นทุนรวม"
                value={formatUsd(portfolio.costBasis)}
                hint={fx ? formatThb(portfolio.costBasis, fx.rate) : undefined}
              />
            </StatCell>
            <StatCell>
              <Stat
                label="กำไร/ขาดทุนที่ยังไม่ขาย"
                value={formatUsd(portfolio.pnl, { signed: true })}
                tone={portfolio.pnl >= 0 ? "positive" : "negative"}
                hint={
                  <>
                    <Delta value={portfolio.pnlPct} text={formatPct(portfolio.pnlPct)} />
                    {fx ? (
                      <span className="num block">
                        {formatThb(portfolio.pnl, fx.rate, { signed: true })}
                      </span>
                    ) : null}
                  </>
                }
              />
            </StatCell>
            <StatCell>
              <Stat
                label="สถานะ"
                value={`${positions.length}`}
                hint={`${portfolio.sectors.length} กลุ่มธุรกิจ · ใหญ่สุด ${formatWeight(portfolio.topWeight)}`}
              />
            </StatCell>
          </StatStrip>

          <div
            className="reveal"
            style={{ "--reveal-index": 1 } as React.CSSProperties}
          >
            <Panel
              title="รายการถือครอง"
              description="กดหัวคอลัมน์เพื่อเรียง กดชื่อหุ้นเพื่อดูเหตุผลของสัญญาณ"
              flush
            >
              <HoldingsTable
                positions={positions}
                history={history}
                thbRate={fx?.rate ?? null}
                scoring={scoring}
              />
            </Panel>
          </div>

          <FxNote fx={fx} className="-mt-2" />

          <div
            className="reveal grid gap-4 lg:grid-cols-2"
            style={{ "--reveal-index": 2 } as React.CSSProperties}
          >
            <Panel
              title="สัดส่วนตามกลุ่มธุรกิจ"
              description={`เพดานกลุ่มละ ${formatWeight(scoring.risk.maxSectorWeight)}`}
            >
              <AllocationBar
                limit={scoring.risk.maxSectorWeight}
                items={portfolio.sectors.map((sector) => ({
                  label: sector.sector,
                  weight: sector.weight,
                  // กลุ่มที่เป็น ETF ตลาดกว้างล้วนไม่นับเทียบเพดานกลุ่ม
                  limit: sector.exemptFromSectorLimit ? 1 : undefined,
                }))}
              />
            </Panel>

            <Panel title="กฎที่ระบบใช้เตือน" description="ปรับได้ที่หน้า ตั้งค่า">
              <dl className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">หุ้นตัวเดียวไม่เกิน</dt>
                  <dd className="num title-4">{formatWeight(scoring.risk.caps.stock)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">ETF ตลาดกว้างไม่เกิน</dt>
                  <dd className="num title-4">{formatWeight(scoring.risk.caps.etf)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">ETF เฉพาะกลุ่มไม่เกิน</dt>
                  <dd className="num title-4">{formatWeight(scoring.risk.caps.etf_sector)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">กลุ่มธุรกิจเดียวไม่เกิน</dt>
                  <dd className="num title-4">{formatWeight(scoring.risk.maxSectorWeight)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">จุดยอมแพ้</dt>
                  <dd className="num title-4">{scoring.priceRules.atrStopMultiple} เท่าของ ATR</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="body-6 text-muted-foreground">เป้าหมาย</dt>
                  <dd className="num title-4">{scoring.priceRules.atrTargetMultiple} เท่าของ ATR</dd>
                </div>
              </dl>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
