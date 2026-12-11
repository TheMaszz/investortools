"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { removeHoldingAction } from "@/app/(app)/portfolio/actions";

export function DeleteHoldingButton({ id, symbol }: { id: number; symbol: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function confirm() {
    startTransition(async () => {
      const result = await removeHoldingAction(id);
      if (result.ok) {
        toast.success(result.message ?? "ลบรายการแล้ว");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(result.error ?? "ลบไม่สำเร็จ");
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`ลบ ${symbol} ออกจากพอร์ต`}
            className="text-muted-foreground hover:text-negative"
          />
        }
      >
        <Trash size={15} aria-hidden />
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>ลบ {symbol} ออกจากพอร์ต?</AlertDialogTitle>
          <AlertDialogDescription>
            ข้อมูลราคาและสัญญาณของหุ้นตัวนี้จะยังอยู่ในสมุดสัญญาณ แต่จะไม่ถูกนับในพอร์ตอีก
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>ยกเลิก</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? "กำลังลบ..." : "ลบรายการ"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
