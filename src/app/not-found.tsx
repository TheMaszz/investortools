import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4">
      <div className="w-full max-w-md text-center">
        <BrandMark className="mx-auto" />
        <p className="num caption-3 mt-6 tracking-widest text-muted-foreground">404</p>
        <h1 className="heading-4 hero-heading balance mt-3">ไม่พบหน้าที่ต้องการ</h1>
        <p className="body-3 pretty mt-4 text-muted-foreground">
          ลิงก์นี้อาจถูกย้ายหรือพิมพ์ผิด ถ้าเป็นหุ้นที่ยังไม่อยู่ในพอร์ต ให้เพิ่มเข้าพอร์ตก่อนจึงจะมีหน้าวิเคราะห์
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="button-sm inline-flex items-center justify-center rounded-lg bg-primary px-3 py-2 text-primary-foreground transition-colors duration-300 ease-base hover:bg-primary/85 focus-ring active:translate-y-px"
          >
            กลับไปภาพรวม
          </Link>
          <Link
            href="/portfolio"
            className="button-sm inline-flex items-center justify-center rounded-lg border border-border bg-card px-3 py-2 text-foreground transition-colors duration-300 ease-base hover:bg-surface focus-ring active:translate-y-px"
          >
            เปิดพอร์ต
          </Link>
        </div>
      </div>
    </main>
  );
}
