"use client";

import { useSyncExternalStore, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowsClockwise, MagnifyingGlass } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getMarketStatus, type MarketPhase } from "@/lib/market";
import { BrandMark } from "./brand-mark";
import { useCommandPalette } from "./command-palette";

const PHASE_DOT: Record<MarketPhase, string> = {
  open: "bg-positive",
  pre: "bg-caution",
  after: "bg-caution",
  closed: "bg-muted-foreground",
};

function subscribeMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

function minuteSnapshot() {
  return Math.floor(Date.now() / 60_000);
}

function MarketStatusChip() {
  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, () => null);

  if (minute == null) {
    return <span className="h-5 w-24 rounded-md bg-surface" aria-hidden />;
  }

  const status = getMarketStatus(new Date(minute * 60_000));
  return (
    <span className="inline-flex items-center gap-2" title={status.detail}>
      <span
        className={cn(
          "size-2 rounded-full",
          PHASE_DOT[status.phase],
          status.phase === "open" && "animate-pulse",
        )}
        aria-hidden
      />
      <span className="caption-4 text-foreground">{status.label}</span>
      <span className="caption-5 hidden text-muted-foreground xl:inline">{status.detail}</span>
    </span>
  );
}

export function TopBar({ freshness }: { freshness?: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { setOpen } = useCommandPalette();

  function refresh() {
    startTransition(() => {
      router.refresh();
      toast.success("โหลดข้อมูลล่าสุดจากฐานข้อมูลแล้ว");
    });
  }

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-lg focus-ring lg:hidden"
          aria-label="InvestorTools หน้าภาพรวม"
        >
          <BrandMark />
          <span className="title-4">InvestorTools</span>
        </Link>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="hidden w-full max-w-sm items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-muted-foreground transition-colors duration-300 ease-base hover:bg-surface focus-ring lg:flex"
          aria-label="เปิดการค้นหา"
        >
          <MagnifyingGlass size={16} aria-hidden />
          <span className="body-6 flex-1">ค้นหาหุ้นหรือหน้า</span>
          <kbd className="caption-4 rounded-md border border-border bg-surface px-2 py-0.5">
            Ctrl K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-4">
          <div className="hidden items-center gap-4 md:flex">
            {freshness}
            <span className="h-4 w-px bg-border" aria-hidden />
          </div>
          <MarketStatusChip />

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors duration-300 ease-base hover:bg-surface hover:text-foreground focus-ring lg:hidden"
            aria-label="เปิดการค้นหา"
          >
            <MagnifyingGlass size={16} aria-hidden />
          </button>

          <button
            type="button"
            onClick={refresh}
            disabled={isPending}
            className="button-sm inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-foreground transition-colors duration-300 ease-base hover:bg-surface focus-ring disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="โหลดข้อมูลหน้านี้ใหม่"
          >
            <ArrowsClockwise
              size={16}
              className={cn(isPending && "animate-spin")}
              aria-hidden
            />
            <span className="hidden sm:inline">รีเฟรช</span>
          </button>
        </div>
      </div>
    </header>
  );
}
