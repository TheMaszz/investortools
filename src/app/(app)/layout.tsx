import { Suspense } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CommandPaletteProvider } from "@/components/layout/command-palette";
import {
  DataFreshness,
  DataFreshnessFallback,
} from "@/components/layout/data-freshness";
import { MobileNav } from "@/components/layout/mobile-nav";
import { PaletteLoader } from "@/components/layout/palette-loader";
import { TopBar } from "@/components/layout/top-bar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <CommandPaletteProvider>
      <div className="min-h-svh">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
        >
          ข้ามไปเนื้อหาหลัก
        </a>

        <AppSidebar />

        <div className="lg:pl-60">
          <TopBar
            freshness={
              <Suspense fallback={<DataFreshnessFallback />}>
                <DataFreshness />
              </Suspense>
            }
          />
          <main
            id="main-content"
            className="mx-auto w-full max-w-7xl px-4 py-8 pb-24 lg:px-8 lg:py-10 lg:pb-12"
          >
            {children}
            <footer className="mt-16 border-t border-border pt-6">
              <p className="caption-5 pretty max-w-[680px] text-muted-foreground">
                InvestorTools ช่วยอ่านข้อมูลและจัดระเบียบการตัดสินใจ ไม่ใช่คำแนะนำการลงทุน
                และไม่รับประกันผลตอบแทน ตรวจสอบข้อมูลต้นทางก่อนใช้เสมอ
              </p>
            </footer>
          </main>
        </div>

        <MobileNav />
        <Suspense fallback={null}>
          <PaletteLoader />
        </Suspense>
      </div>
    </CommandPaletteProvider>
  );
}
