"use client";

import { Warning } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex min-h-[60svh] flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-12 text-center"
    >
      <div className="flex size-12 items-center justify-center rounded-xl border border-border bg-surface text-caution">
        <Warning size={22} weight="fill" aria-hidden />
      </div>
      <h2 className="title-2 mt-4">โหลดข้อมูลไม่สำเร็จ</h2>
      <p className="body-6 pretty mt-2 max-w-md text-muted-foreground">
        อ่านข้อมูลจากฐานข้อมูลหรือคำนวณผลไม่สำเร็จ ลองโหลดใหม่ ถ้ายังเป็นอยู่ให้ตรวจว่าโฟลเดอร์
        data เขียนได้และไม่มีโปรแกรมอื่นเปิดไฟล์ฐานข้อมูลอยู่
      </p>
      {error.message ? (
        <p className="mt-3 max-w-md rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs break-all text-muted-foreground">
          {error.message}
        </p>
      ) : null}
      <Button onClick={reset} className="mt-6">
        ลองอีกครั้ง
      </Button>
    </div>
  );
}
