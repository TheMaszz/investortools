import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Flat surface for one topic. `flush` removes content padding so lists and
 * tables can run edge to edge, with a divider under the heading.
 */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
  flush = false,
  warm = false,
  as: Tag = "section",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  flush?: boolean;
  warm?: boolean;
  as?: "section" | "div" | "article" | "aside";
}) {
  return (
    <Tag
      className={cn(
        "rounded-2xl border border-border",
        warm ? "bg-surface-warm" : "bg-card",
        className,
      )}
    >
      {title ? (
        <header
          className={cn(
            "flex items-start justify-between gap-4 px-6 pt-6",
            flush && "border-b border-border pb-4",
          )}
        >
          <div className="min-w-0">
            <h2 className="title-3 text-foreground">{title}</h2>
            {description ? (
              <p className="caption-2 pretty mt-1 text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      <div
        className={cn(
          flush ? "p-0" : title ? "px-6 pt-4 pb-6" : "p-6",
          contentClassName,
        )}
      >
        {children}
      </div>
    </Tag>
  );
}

export function PanelLink({ children }: { children: ReactNode }) {
  return <span className="caption-1 text-muted-foreground">{children}</span>;
}
