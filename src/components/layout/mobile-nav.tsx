"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DotsThree, ShieldCheck, SquaresFour } from "@phosphor-icons/react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NAV_ITEMS, isNavItemActiveForPath } from "@/config/nav";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { NavList } from "./app-sidebar";
import { NAV_ICONS } from "./nav-icons";

function BottomTabs() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = NAV_ITEMS.filter((item) => item.primary);
  const moreActive = NAV_ITEMS.filter((item) => !item.primary).some((item) =>
    isNavItemActiveForPath(item.href, pathname),
  );

  const tabClass = (active: boolean) =>
    cn(
      "flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 transition-colors duration-300 ease-base focus-ring",
      active ? "text-foreground" : "text-muted-foreground",
    );

  return (
    <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 pt-2">
      {primary.map((item) => {
        const active = isNavItemActiveForPath(item.href, pathname);
        const Icon = NAV_ICONS[item.href] ?? SquaresFour;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={tabClass(active)}
            >
              <Icon size={22} weight={active ? "fill" : "regular"} aria-hidden />
              <span className="caption-4 truncate">{item.label}</span>
            </Link>
          </li>
        );
      })}
      <li>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={cn(tabClass(moreActive), "w-full")}>
            <DotsThree size={22} weight="bold" aria-hidden />
            <span className="caption-4">เพิ่มเติม</span>
          </SheetTrigger>
          <SheetContent
            side="right"
            showCloseButton
            className="max-w-none bg-background/95 backdrop-blur-2xl sm:max-w-none"
          >
            <SheetHeader className="px-6 pt-4 pb-6">
              <div className="flex items-center gap-3">
                <BrandMark />
                <div>
                  <SheetTitle className="title-4">InvestorTools</SheetTitle>
                  <SheetDescription className="caption-5">โต๊ะวิเคราะห์ส่วนตัว</SheetDescription>
                </div>
              </div>
            </SheetHeader>
            <nav aria-label="เมนูทั้งหมด" className="flex-1 overflow-y-auto px-3 pb-6">
              <NavList animate onNavigate={() => setOpen(false)} />
            </nav>
            <div className="flex items-start gap-3 border-t border-border px-6 py-4">
              <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-positive" aria-hidden />
              <p className="caption-5 pretty text-muted-foreground">
                อ่านอย่างเดียว ไม่เชื่อมสิทธิ์ซื้อขาย คุณเป็นคนตัดสินใจเอง
              </p>
            </div>
          </SheetContent>
        </Sheet>
      </li>
    </ul>
  );
}

export function MobileNav() {
  return (
    <nav
      aria-label="เมนูมือถือ"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <Suspense fallback={<div className="h-16" aria-hidden />}>
        <BottomTabs />
      </Suspense>
    </nav>
  );
}
