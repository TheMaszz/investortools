"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, SquaresFour } from "@phosphor-icons/react";
import { NAV_GROUPS, NAV_ITEMS, isNavItemActiveForPath } from "@/config/nav";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { NAV_ICONS } from "./nav-icons";

export function NavList({
  onNavigate,
  animate = false,
}: {
  onNavigate?: () => void;
  animate?: boolean;
}) {
  const pathname = usePathname();
  let index = 0;

  return (
    <div className="flex flex-col gap-6">
      {NAV_GROUPS.map((group) => {
        const items = NAV_ITEMS.filter((item) => item.group === group.id);
        return (
          <div key={group.id}>
            <p className="caption-4 px-3 pb-2 text-muted-foreground">{group.label}</p>
            <ul className="flex flex-col gap-1">
              {items.map((item) => {
                const active = isNavItemActiveForPath(item.href, pathname);
                const Icon = NAV_ICONS[item.href] ?? SquaresFour;
                const style = animate
                  ? ({ "--menu-index": index++ } as React.CSSProperties)
                  : undefined;

                return (
                  <li key={item.href} className={cn(animate && "menu-in")} style={style}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-3 py-2 transition-colors duration-300 ease-base focus-ring",
                        active
                          ? "bg-surface text-foreground"
                          : "text-muted-foreground hover:bg-surface/60 hover:text-foreground",
                      )}
                    >
                      <Icon
                        size={18}
                        weight={active ? "fill" : "regular"}
                        className="shrink-0"
                        aria-hidden
                      />
                      <span className="button-sm">{item.label}</span>
                      {item.badge ? (
                        <span className="caption-5 ml-auto rounded-md border border-border px-2 py-0.5 text-muted-foreground">
                          {item.badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function NavListSkeleton() {
  return (
    <div className="flex flex-col gap-1" aria-hidden>
      {NAV_ITEMS.map((item) => (
        <div key={item.href} className="flex items-center gap-3 px-3 py-2">
          <span className="size-4 rounded-md bg-surface" />
          <span className="h-4 w-20 rounded-md bg-surface" />
        </div>
      ))}
    </div>
  );
}

export function AppSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-background lg:flex">
      <Link
        href="/"
        className="flex h-16 items-center gap-3 px-6 focus-ring"
        aria-label="InvestorTools หน้าภาพรวม"
      >
        <BrandMark />
        <div className="min-w-0">
          <p className="title-4 truncate text-foreground">InvestorTools</p>
          <p className="caption-5 truncate text-muted-foreground">โต๊ะวิเคราะห์ส่วนตัว</p>
        </div>
      </Link>

      <nav aria-label="เมนูหลัก" className="flex-1 overflow-y-auto px-3 py-6">
        <Suspense fallback={<NavListSkeleton />}>
          <NavList />
        </Suspense>
      </nav>

      <div className="p-3">
        <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4">
          <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-positive" aria-hidden />
          <div>
            <p className="caption-3 text-foreground">อ่านอย่างเดียว</p>
            <p className="caption-5 pretty mt-1 text-muted-foreground">
              ไม่เชื่อมสิทธิ์ซื้อขาย ไม่ส่งคำสั่งไปที่โบรกเกอร์
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}
