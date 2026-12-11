import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" className="size-5" fill="none">
        <path
          d="M12 44 L26 30 L34 37 L52 18"
          stroke="#0a0a0a"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="52" cy="18" r="5" fill="#22c55e" />
      </svg>
    </span>
  );
}
