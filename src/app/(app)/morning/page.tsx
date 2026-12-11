import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { ListSkeleton } from "@/components/common/skeletons";
import { Panel } from "@/components/common/panel";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton, TextLink } from "@/components/common/link-button";
import { NewsList } from "@/components/common/news-list";
import { ConfidenceRing, SignalBadge } from "@/components/common/signal-badge";
import { NewsDigestList } from "@/components/morning/news-digest";
import { latestBrief } from "@/lib/db/repositories/briefs";
import { latestNewsDigest } from "@/lib/db/repositories/digests";
import { listRecentSignals } from "@/lib/db/repositories/signals";
import { latestNews } from "@/lib/db/repositories/news";
import { listHoldingSymbols } from "@/lib/db/repositories/holdings";
import { getPortfolioSummary } from "@/lib/portfolio/service";
import { formatDate, formatDateTime, formatFullDate, formatUsd } from "@/lib/format";
import type { CSSProperties } from "react";

export const metadata = { title: "สรุปเช้า" };

const KIND_LABEL = {
  signal: "สัญญาณ",
  news: "ข่าว",
  risk: "ความเสี่ยง",
} as const;

function reveal(index: number): CSSProperties {
  return { "--reveal-index": index } as CSSProperties;
}

export default function MorningPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <MorningContent />
    </Suspense>
  );
}

async function MorningContent() {
  await connection();

  const brief = latestBrief();
  const digest = latestNewsDigest();
  const signals = listRecentSignals(8);
  const symbols = listHoldingSymbols();
  const news = latestNews(symbols, 8);
  const today = new Date();

  if (!brief && !digest && signals.length === 0 && news.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="สรุปเช้า"
          description={formatFullDate(today.toISOString())}
        />
        <EmptyState
          title="ยังไม่มีข้อมูลสำหรับสรุปเช้า"
          description="ตั้ง FINNHUB_API_KEY และ SEC_USER_AGENT แล้วรันงานรายวัน ระบบจะดึงราคา ข่าว และสร้างสรุปให้อัตโนมัติ"
          action={<LinkButton href="/settings">ไปที่หน้าตั้งค่า</LinkButton>}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="สรุปเช้า"
        description={`${formatFullDate(today.toISOString())} · เรียงตามสิ่งที่ต้องตัดสินใจ ไม่ใช่ตามเวลาที่ข้อมูลเข้ามา`}
        actions={<LinkButton href="/journal">เปิดสมุดสัญญาณ</LinkButton>}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="reveal" style={reveal(0)}>
            <Panel
              title="สรุปหลัก"
              description={brief ? `ข้อมูลวันที่ ${formatDate(brief.date)}` : undefined}
              warm
            >
              {brief ? (
                <>
                  <p className="body-2 pretty">{brief.summary}</p>
                  <ol className="mt-6 flex flex-col gap-4">
                    {brief.items.map((item, index) => (
                      <li
                        key={`${item.text}-${index}`}
                        className="flex items-start gap-4 border-t border-border pt-4"
                      >
                        <span className="num caption-4 mt-0.5 w-6 shrink-0 text-muted-foreground">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="caption-4 text-muted-foreground">
                            {KIND_LABEL[item.kind]}
                            {item.symbol ? (
                              <>
                                {" · "}
                                <Link
                                  href={`/tickers/${item.symbol}`}
                                  className="num rounded-sm text-foreground underline underline-offset-4 focus-ring"
                                >
                                  {item.symbol}
                                </Link>
                              </>
                            ) : null}
                          </p>
                          <p className="body-5 pretty mt-1">{item.text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <p className="body-6 text-muted-foreground">
                  ยังไม่มีสรุปจากงานรายวัน แต่มีสัญญาณที่บันทึกไว้ให้ตรวจสอบด้านข้าง
                </p>
              )}
            </Panel>
          </div>

          <div className="reveal" style={reveal(1)}>
            <Panel
              title="ข่าวที่ควรอ่านวันนี้"
              description={
                digest
                  ? `สรุปเป็นไทยโดย AI · อัปเดต ${formatDateTime(digest.createdAt)}`
                  : "คัดข่าวที่กระทบหุ้นที่คุณถือ พร้อมอธิบายว่ากระทบอย่างไร"
              }
              flush
            >
              {digest ? (
                <NewsDigestList digest={digest} />
              ) : (
                <p className="body-6 pretty px-6 py-8 text-muted-foreground">
                  ยังไม่มีสรุปข่าวภาษาไทย รันงานรายวันที่หน้าตั้งค่า ระบบจะคัดข่าวและอธิบายผลต่อหุ้นที่ถือให้ ต้องตั้ง AI provider (เช่น GEMINI_API_KEY) ไว้ก่อน
                </p>
              )}
            </Panel>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="reveal" style={reveal(2)}>
            <Panel
              title="สัญญาณล่าสุด"
              action={<TextLink href="/journal">ทั้งหมด</TextLink>}
              flush
            >
              {signals.length > 0 ? (
                <ul className="divide-y divide-border">
                  {signals.slice(0, 6).map((signal) => (
                    <li key={signal.id}>
                      <Link
                        href={`/tickers/${signal.symbol}`}
                        className="flex items-start justify-between gap-3 px-6 py-4 transition-colors duration-300 ease-base hover:bg-surface/60 focus-ring"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-3">
                            <span className="num title-4">{signal.symbol}</span>
                            <SignalBadge action={signal.action} />
                          </div>
                          <p className="caption-5 pretty mt-2 line-clamp-2 text-muted-foreground">
                            {signal.summary ?? signal.entryReasons[0] ?? "ไม่มีสรุป"}
                          </p>
                        </div>
                        <ConfidenceRing value={signal.confidence} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="body-6 px-6 py-8 text-muted-foreground">ยังไม่มีสัญญาณที่บันทึกไว้</p>
              )}
            </Panel>
          </div>

          <div className="reveal" style={reveal(3)}>
            <Panel title={digest ? "ข่าวล่าสุดทั้งหมด" : "ข่าวที่ควรอ่าน"} flush>
              {news.length > 0 ? (
                <NewsList items={news.slice(0, 4)} />
              ) : (
                <p className="body-6 px-6 py-8 text-muted-foreground">
                  ยังไม่มีข่าวที่วิเคราะห์แล้ว
                </p>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
