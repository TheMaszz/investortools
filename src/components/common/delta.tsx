import { ArrowDownRight, ArrowUpRight, Minus } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { formatPct } from "@/lib/format";

/** Signed change with an arrow, so direction never depends on color alone. */
export function Delta({
  value,
  text,
  className,
  iconSize = 12,
}: {
  value: number;
  text?: string;
  className?: string;
  iconSize?: number;
}) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span
      className={cn(
        "num inline-flex items-center gap-1",
        value > 0 && "text-positive",
        value < 0 && "text-negative",
        value === 0 && "text-muted-foreground",
        className,
      )}
    >
      <Icon size={iconSize} weight="bold" aria-hidden />
      {text ?? formatPct(value)}
    </span>
  );
}
