import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  meta,
  back,
  hero = false,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  back?: { href: string; label: string };
  hero?: boolean;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-4", className)}>
      {back ? (
        <Link
          href={back.href}
          className="caption-1 inline-flex w-fit items-center gap-2 rounded-md text-muted-foreground transition-colors duration-300 ease-base hover:text-foreground focus-ring"
        >
          <ArrowLeft size={14} aria-hidden />
          {back.label}
        </Link>
      ) : null}

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[680px]">
          <h1 className={cn("balance", hero ? "heading-4 hero-heading" : "heading-5")}>{title}</h1>
          {description ? (
            <p className="body-6 pretty mt-2 text-muted-foreground">{description}</p>
          ) : null}
          {meta ? <div className="mt-3 flex flex-wrap items-center gap-3">{meta}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </header>
  );
}
