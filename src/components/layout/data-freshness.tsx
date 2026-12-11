import { connection } from "next/server";
import { formatDistanceToNowStrict } from "date-fns";
import { th } from "date-fns/locale";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { latestQuoteTimestamp } from "@/lib/db/repositories/quotes";
import { cn } from "@/lib/utils";

const STALE_AFTER_HOURS = 36;

function hoursSince(date: Date) {
  return (Date.now() - date.getTime()) / 3_600_000;
}

export async function DataFreshness() {
  await connection();

  const timestamp = latestQuoteTimestamp();
  if (!timestamp) {
    return (
      <span className="caption-4 inline-flex items-center gap-2 text-muted-foreground">
        ยังไม่มีราคา
      </span>
    );
  }

  const date = new Date(timestamp);
  const ageHours = hoursSince(date);
  const stale = ageHours > STALE_AFTER_HOURS;
  const relative =
    ageHours < 1
      ? "เมื่อสักครู่"
      : formatDistanceToNowStrict(date, { locale: th, addSuffix: true });

  return (
    <span
      className={cn(
        "caption-4 inline-flex items-center gap-2",
        stale ? "text-caution" : "text-muted-foreground",
      )}
      title={`ราคาล่าสุดในฐานข้อมูล ${date.toISOString()}`}
    >
      {stale ? <Warning size={14} weight="fill" aria-hidden /> : null}
      ราคาล่าสุด {relative}
      {stale ? " ข้อมูลเก่า" : ""}
    </span>
  );
}

export function DataFreshnessFallback() {
  return <span className="h-4 w-28 rounded-md bg-surface" aria-hidden />;
}
