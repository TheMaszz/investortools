import { Equals, TrendDown, TrendUp, ArrowLineDown } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";
import { actionLabel } from "@/lib/scoring/score";
import type { SignalAction } from "@/lib/domain/types";

const tone: Record<SignalAction, string> = {
  buy: "text-positive",
  hold: "text-foreground",
  trim: "text-caution",
  sell: "text-negative",
};

const icons = {
  buy: TrendUp,
  hold: Equals,
  trim: ArrowLineDown,
  sell: TrendDown,
} as const;

export function SignalBadge({
  action,
  className,
  size = "sm",
}: {
  action: SignalAction;
  className?: string;
  size?: "sm" | "lg";
}) {
  const Icon = icons[action];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-md border border-border bg-surface whitespace-nowrap",
        size === "sm" ? "caption-3 px-2 py-1" : "button-sm gap-2 rounded-lg px-3 py-2",
        tone[action],
        className,
      )}
    >
      <Icon size={size === "sm" ? 12 : 16} weight="bold" aria-hidden />
      {actionLabel(action)}
    </span>
  );
}

/** Small arc showing confidence. The number stays beside it for exact reading. */
export function ConfidenceRing({
  value,
  size = 28,
  className,
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  const stroke = 3;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <span
      className={cn("inline-flex items-center gap-2", className)}
      role="img"
      aria-label={`ความมั่นใจ ${Math.round(clamped)} เปอร์เซ็นต์`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-strong)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--foreground)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </svg>
      <span className="num caption-3 text-foreground">{Math.round(clamped)}%</span>
    </span>
  );
}
