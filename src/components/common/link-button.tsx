import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const variants = {
  primary: "border-transparent bg-primary text-primary-foreground hover:bg-primary/85",
  outline: "border-border bg-card text-foreground hover:bg-surface",
  ghost: "border-transparent text-muted-foreground hover:bg-surface hover:text-foreground",
} as const;

export function LinkButton({
  href,
  children,
  variant = "outline",
  className,
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof variants;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "button-sm inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 whitespace-nowrap transition-[color,background-color,border-color,transform] duration-300 ease-base focus-ring active:translate-y-px",
        variants[variant],
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Quiet inline link used for "see all" actions in panel headers. */
export function TextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "caption-1 inline-flex items-center gap-1 rounded-md text-muted-foreground transition-colors duration-300 ease-base hover:text-foreground focus-ring",
        className,
      )}
    >
      {children}
    </Link>
  );
}
