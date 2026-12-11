import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "positive" | "negative" | "caution" | "neutral";

const toneClass: Record<Tone, string> = {
  positive: "text-positive",
  negative: "text-negative",
  caution: "text-caution",
  neutral: "text-foreground",
};

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
  size = "md",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="caption-4 text-muted-foreground">{label}</p>
      <p
        className={cn(
          "num mt-1 truncate",
          size === "lg" ? "heading-3" : size === "md" ? "heading-5" : "title-2",
          toneClass[tone],
        )}
      >
        {value}
      </p>
      {hint ? <div className="caption-5 mt-1 text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

/** Cells separated by a one pixel gap on the border color, so wrapping stays clean. */
export function StatStrip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-px overflow-hidden rounded-xl bg-border", className)}>
      {children}
    </div>
  );
}

export function StatCell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("bg-card px-4 py-4 sm:px-6", className)}>{children}</div>;
}
