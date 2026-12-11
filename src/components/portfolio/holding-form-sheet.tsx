"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { PencilSimple, Plus } from "@phosphor-icons/react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addHoldingAction, updateHoldingAction } from "@/app/(app)/portfolio/actions";
import { formatUsd } from "@/lib/format";
import { ASSET_TYPES, ASSET_TYPE_LABELS } from "@/lib/domain/asset-type";
import type { Holding } from "@/lib/domain/types";
import type { HoldingFormState } from "@/lib/validation/holding";

const SECTORS = [
  "Technology",
  "Communication Services",
  "Consumer Discretionary",
  "Consumer Staples",
  "Health Care",
  "Financials",
  "Industrials",
  "Energy",
  "Utilities",
  "Real Estate",
  "Materials",
  "ETF",
];

const initialState: HoldingFormState = { ok: false };

function Field({
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="caption-1 text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="caption-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const selectClass =
  "w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground transition-colors duration-300 ease-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:text-sm";

function HoldingForm({
  holding,
  onDone,
}: {
  holding?: Holding;
  onDone: () => void;
}) {
  const router = useRouter();
  const editing = Boolean(holding);
  const [shares, setShares] = useState(holding ? String(holding.shares) : "");
  const [avgCost, setAvgCost] = useState(holding ? String(holding.avgCost) : "");

  const [state, formAction, pending] = useActionState(
    async (previous: HoldingFormState, formData: FormData) => {
      const result = editing
        ? await updateHoldingAction(previous, formData)
        : await addHoldingAction(previous, formData);

      if (result.ok) {
        toast.success(result.message ?? (editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มหุ้นแล้ว"));
        onDone();
        router.refresh();
      } else if (result.error) {
        toast.error(result.error);
      }
      return result;
    },
    initialState,
  );

  const total = Number(shares) * Number(avgCost);

  return (
    <form action={formAction} className="flex flex-1 flex-col overflow-y-auto">
      {holding ? <input type="hidden" name="id" value={holding.id} /> : null}
      {holding ? <input type="hidden" name="symbol" value={holding.symbol} /> : null}

      <div className="flex flex-col gap-4 px-6 py-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="สัญลักษณ์" htmlFor="symbol">
            <Input
              id="symbol"
              name={editing ? undefined : "symbol"}
              placeholder="AAPL"
              required
              autoComplete="off"
              autoCapitalize="characters"
              disabled={editing}
              defaultValue={holding?.symbol}
              maxLength={12}
              className="uppercase"
            />
          </Field>

          <Field
            label="ประเภท"
            htmlFor="assetType"
            hint="ETF ไม่มีงบบริษัท ระบบจะข้ามชั้นพื้นฐานและมูลค่า และใช้เพดานสัดส่วนในพอร์ตตามประเภท"
          >
            <select
              id="assetType"
              name="assetType"
              defaultValue={holding?.assetType ?? "stock"}
              className={selectClass}
            >
              {ASSET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {ASSET_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </Field>

          <Field label="จำนวนหุ้น" htmlFor="shares">
            <Input
              id="shares"
              name="shares"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="10"
              required
              value={shares}
              onChange={(event) => setShares(event.target.value)}
            />
          </Field>

          <Field label="ต้นทุนเฉลี่ยต่อหุ้น (USD)" htmlFor="avgCost">
            <Input
              id="avgCost"
              name="avgCost"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="185.40"
              required
              value={avgCost}
              onChange={(event) => setAvgCost(event.target.value)}
            />
          </Field>

          <Field label="กลุ่มธุรกิจ" htmlFor="sector" className="sm:col-span-2">
            <select
              id="sector"
              name="sector"
              defaultValue={holding?.sector ?? ""}
              className={selectClass}
            >
              <option value="">ไม่ระบุ</option>
              {SECTORS.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <p className="num caption-2 rounded-lg border border-border bg-surface px-3 py-2 text-muted-foreground">
          ต้นทุนรวม{" "}
          <span className="text-foreground">
            {Number.isFinite(total) && total > 0 ? formatUsd(total) : "—"}
          </span>
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="บัญชี" htmlFor="account">
            <Input
              id="account"
              name="account"
              placeholder="Webull Individual"
              defaultValue={holding?.account ?? ""}
            />
          </Field>
          <Field label="วันที่เปิดสถานะ" htmlFor="openedAt">
            <Input
              id="openedAt"
              name="openedAt"
              type="date"
              defaultValue={holding?.openedAt ?? ""}
            />
          </Field>
        </div>

        <Field
          label="เหตุผลที่ถือ"
          htmlFor="notes"
          hint="เขียนสั้น ๆ ไว้ย้อนดูภายหลังว่า thesis ยังอยู่หรือไม่"
        >
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={500}
            defaultValue={holding?.notes ?? ""}
            placeholder="เช่น รายได้คลาวด์โตต่อเนื่อง"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground transition-colors duration-300 ease-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
        </Field>

        {state.error ? (
          <p role="alert" className="body-5 text-negative">
            {state.error}
          </p>
        ) : null}
      </div>

      <SheetFooter className="mt-auto flex-row justify-end gap-3 border-t border-border px-6 py-4">
        <Button type="button" variant="outline" onClick={onDone}>
          ยกเลิก
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "กำลังบันทึก" : editing ? "บันทึกการแก้ไข" : "เพิ่มเข้าพอร์ต"}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function AddHoldingPanel({ label = "เพิ่มหุ้น" }: { label?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button />}>
        <Plus size={16} weight="bold" aria-hidden />
        {label}
      </SheetTrigger>
      <SheetContent side="right" className="bg-background">
        <SheetHeader className="border-b border-border px-6 py-4 pr-16">
          <SheetTitle>เพิ่มหุ้นในพอร์ต</SheetTitle>
          <SheetDescription>
            กรอกจำนวนและต้นทุนเฉลี่ยจาก Webull ระบบจะคำนวณมูลค่าและน้ำหนักให้
          </SheetDescription>
        </SheetHeader>
        <HoldingForm onDone={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function EditHoldingButton({ holding }: { holding: Holding }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`แก้ไข ${holding.symbol}`}
            className="text-muted-foreground"
          />
        }
      >
        <PencilSimple size={15} aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="bg-background">
        <SheetHeader className="border-b border-border px-6 py-4 pr-16">
          <SheetTitle>แก้ไข {holding.symbol}</SheetTitle>
          <SheetDescription>
            ซื้อเพิ่มหรือขายบางส่วน ให้ปรับจำนวนหุ้นและต้นทุนเฉลี่ยตามที่ Webull แสดง
          </SheetDescription>
        </SheetHeader>
        <HoldingForm holding={holding} onDone={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
