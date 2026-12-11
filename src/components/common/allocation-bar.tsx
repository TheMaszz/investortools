import { Warning } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { formatWeight } from "@/lib/format";

export interface AllocationItem {
  label: string;
  weight: number;
  caption?: string;
  href?: string;
  /** เพดานเฉพาะรายการนี้ (ไม่ระบุ = ใช้ limit รวมของแถบ) */
  limit?: number;
}

const RAMP = ["#f5f5f5", "#cfcfcf", "#a8a8a8", "#858585", "#666666", "#4a4a4a", "#383838"];

export function rampColor(index: number) {
  return RAMP[Math.min(index, RAMP.length - 1)];
}

/**
 * One stacked bar for composition, with a legend that flags anything over the
 * limit. Colors are a gray ramp, so only a breach gets a hue.
 */
export function AllocationBar({
  items,
  limit,
  maxLegend = 6,
  className,
}: {
  items: AllocationItem[];
  limit: number;
  maxLegend?: number;
  className?: string;
}) {
  const total = items.reduce((sum, item) => sum + item.weight, 0) || 1;

  return (
    <div className={className}>
      <div
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`สัดส่วนพอร์ต ${items.map((item) => `${item.label} ${formatWeight(item.weight)}`).join(" ")}`}
      >
        {items.map((item, index) => (
          <span
            key={item.label}
            className="grow-x h-full first:rounded-l-full last:rounded-r-full"
            style={
              {
                width: `${(item.weight / total) * 100}%`,
                backgroundColor: rampColor(index),
                "--reveal-index": index,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <ul className="mt-4 flex flex-col gap-2">
        {items.slice(0, maxLegend).map((item, index) => {
          const over = item.weight > (item.limit ?? limit);
          return (
            <li key={item.label} className="flex items-center gap-3">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: rampColor(index) }}
                aria-hidden
              />
              <span className="body-5 min-w-0 flex-1 truncate">{item.label}</span>
              {over ? (
                <Warning size={14} weight="fill" className="shrink-0 text-caution" aria-label="เกินเพดาน" />
              ) : null}
              <span
                className={cn(
                  "num body-5 shrink-0",
                  over ? "text-caution" : "text-muted-foreground",
                )}
              >
                {formatWeight(item.weight)}
              </span>
            </li>
          );
        })}
        {items.length > maxLegend ? (
          <li className="caption-5 flex gap-3 text-muted-foreground">
            <span className="size-2 shrink-0" aria-hidden />
            และอีก {items.length - maxLegend} รายการ
          </li>
        ) : null}
      </ul>
    </div>
  );
}
