import { formatDate, formatNumber } from "@/lib/format";
import type { FxRate } from "@/lib/fx";
import { cn } from "@/lib/utils";

export function FxNote({ fx, className }: { fx: FxRate | null; className?: string }) {
  return (
    <p className={cn("caption-5 text-muted-foreground", className)}>
      {fx
        ? `ยอดบาทเป็นค่าประมาณ · 1 USD ≈ ฿${formatNumber(fx.rate, 2)} (อัตราวันที่ ${formatDate(fx.asOf)}${fx.stale ? " · ดึงอัตราใหม่ไม่ได้ ใช้ค่าที่บันทึกไว้" : ""})`
        : "ยังดึงอัตรา USD/THB ไม่ได้ จึงไม่แสดงยอดบาท"}
    </p>
  );
}
