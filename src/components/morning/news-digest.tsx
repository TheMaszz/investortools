import Link from "next/link";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ImpactDirection, NewsDigest } from "@/lib/domain/types";

const DIRECTION: Record<ImpactDirection, { label: string; text: string; dot: string }> = {
  positive: { label: "ส่งผลดี", text: "text-positive", dot: "bg-positive" },
  negative: { label: "ส่งผลเสีย", text: "text-negative", dot: "bg-negative" },
  mixed: { label: "ผลผสม", text: "text-caution", dot: "bg-caution" },
  neutral: { label: "กระทบน้อย", text: "text-muted-foreground", dot: "bg-muted-foreground" },
};

export function NewsDigestList({ digest }: { digest: NewsDigest }) {
  return (
    <div>
      <p className="body-5 pretty px-6 py-4">{digest.overview}</p>

      {digest.items.length > 0 ? (
        <ol className="divide-y divide-border border-t border-border">
          {digest.items.map((item, index) => (
            <li key={`${item.newsId}-${index}`} className="px-6 py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="num caption-4 text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {item.priority >= 4 ? (
                  <span className="caption-4 text-caution">สำคัญสูง</span>
                ) : null}
                {item.news ? (
                  <>
                    <span className="caption-5 text-muted-foreground">{item.news.source}</span>
                    <span className="num caption-5 text-muted-foreground">
                      {formatDate(item.news.publishedAt)}
                    </span>
                  </>
                ) : null}
              </div>

              {item.news?.url ? (
                <a
                  href={item.news.url}
                  target="_blank"
                  rel="noreferrer"
                  className="body-2 pretty mt-2 block rounded-md hover:underline hover:underline-offset-4 focus-ring"
                >
                  {item.headlineTh}
                </a>
              ) : (
                <p className="body-2 pretty mt-2">{item.headlineTh}</p>
              )}
              {item.news ? (
                <p className="caption-5 mt-1 line-clamp-1 text-muted-foreground">
                  ต้นฉบับ: {item.news.headline}
                </p>
              ) : null}

              <p className="body-6 pretty mt-3 text-muted-foreground">{item.whatHappened}</p>

              <div className="mt-4 rounded-lg border border-border bg-surface px-4 py-3">
                <p className="caption-4 text-muted-foreground">ผลกับหุ้นที่คุณถือ</p>
                <ul className="mt-2 flex flex-col gap-3">
                  {item.impacts.map((impact) => {
                    const tone = DIRECTION[impact.direction];
                    return (
                      <li key={impact.symbol} className="flex items-start gap-3">
                        <Link
                          href={`/tickers/${impact.symbol}`}
                          className="num caption-3 mt-0.5 shrink-0 rounded-md border border-border bg-card px-2 py-1 text-foreground transition-colors duration-300 ease-base hover:bg-surface-raised focus-ring"
                        >
                          {impact.symbol}
                        </Link>
                        <p className="body-6 pretty min-w-0">
                          <span className={cn("caption-4 mr-2 inline-flex items-center gap-1", tone.text)}>
                            <span className={cn("size-1.5 rounded-full", tone.dot)} aria-hidden />
                            {tone.label}
                          </span>
                          {impact.how}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      <p className="caption-5 border-t border-border px-6 py-3 text-muted-foreground">
        สรุปโดย AI จากหัวข่าวและเนื้อหาย่อ ไม่ใช่คำแนะนำซื้อขาย ควรเปิดอ่านข่าวต้นฉบับก่อนตัดสินใจ
      </p>
    </div>
  );
}
