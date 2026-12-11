import { cn } from "@/lib/utils";

/**
 * Server rendered mini chart. Stretches to its box, so the stroke uses
 * `vector-effect` to keep a constant line width.
 */
export function Sparkline({
  points,
  className,
  label,
  fill = false,
  tone = "auto",
  showEnd = false,
}: {
  points: number[];
  className?: string;
  label: string;
  fill?: boolean;
  tone?: "auto" | "neutral";
  showEnd?: boolean;
}) {
  if (points.length < 2) return null;

  const width = 120;
  const height = 32;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((value, index) => {
    const x = index * step;
    const y = height - ((value - min) / range) * (height - 6) - 3;
    return [x, y] as const;
  });

  const line = coords.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const rising = points[points.length - 1] >= points[0];
  const color =
    tone === "neutral" ? "var(--muted-foreground)" : rising ? "var(--positive)" : "var(--negative)";
  const last = coords[coords.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-8 w-full", className)}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      {fill ? (
        <polygon
          points={`0,${height} ${line} ${width},${height}`}
          fill={color}
          fillOpacity="0.12"
        />
      ) : null}
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {showEnd ? <circle cx={last[0]} cy={last[1]} r="2" fill={color} /> : null}
    </svg>
  );
}
