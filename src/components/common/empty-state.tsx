import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 text-center",
        compact ? "py-8" : "py-16",
        className,
      )}
    >
      {icon ? (
        <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-surface text-muted-foreground">
          {icon}
        </div>
      ) : null}
      <h3 className={cn("title-3 text-foreground", icon && "mt-4")}>{title}</h3>
      <p className="body-6 pretty mt-2 max-w-md text-muted-foreground">{description}</p>
      {action ? <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{action}</div> : null}
    </div>
  );
}
