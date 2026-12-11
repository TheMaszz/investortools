"use server";

import { revalidatePath } from "next/cache";
import { createHolding, removeHolding, updateHolding } from "@/lib/db/repositories/holdings";
import { holdingInputSchema, type HoldingFormState } from "@/lib/validation/holding";
import { formatNumber } from "@/lib/format";

export async function addHoldingAction(
  _previous: HoldingFormState,
  formData: FormData,
): Promise<HoldingFormState> {
  const parsed = holdingInputSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง",
    };
  }

  try {
    const holding = createHolding(parsed.data);
    revalidatePath("/");
    revalidatePath("/portfolio");
    revalidatePath("/risk");
    return {
      ok: true,
      message: `เพิ่ม ${holding.symbol} ${formatNumber(holding.shares, 0)} หุ้นแล้ว`,
    };
  } catch {
    return {
      ok: false,
      error: "บันทึกไม่สำเร็จ ตรวจสอบว่าฐานข้อมูลเขียนได้หรือไม่",
    };
  }
}

export async function updateHoldingAction(
  _previous: HoldingFormState,
  formData: FormData,
): Promise<HoldingFormState> {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, error: "ไม่พบรายการที่ต้องการแก้ไข" };
  }

  const parsed = holdingInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ถูกต้อง",
    };
  }

  try {
    const updated = updateHolding(id, {
      assetType: parsed.data.assetType,
      shares: parsed.data.shares,
      avgCost: parsed.data.avgCost,
      sector: parsed.data.sector,
      account: parsed.data.account,
      openedAt: parsed.data.openedAt,
      notes: parsed.data.notes,
    });
    if (!updated) return { ok: false, error: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว" };

    revalidatePath("/");
    revalidatePath("/portfolio");
    revalidatePath("/risk");
    return { ok: true, message: `บันทึก ${updated.symbol} แล้ว` };
  } catch {
    return {
      ok: false,
      error: "บันทึกไม่สำเร็จ ตรวจสอบว่าฐานข้อมูลเขียนได้หรือไม่",
    };
  }
}

export async function removeHoldingAction(id: number): Promise<HoldingFormState> {
  try {
    const removed = removeHolding(id);
    if (!removed) return { ok: false, error: "ไม่พบรายการนี้ อาจถูกลบไปแล้ว" };

    revalidatePath("/");
    revalidatePath("/portfolio");
    revalidatePath("/risk");
    return { ok: true, message: "ลบรายการแล้ว" };
  } catch {
    return { ok: false, error: "ลบไม่สำเร็จ ลองอีกครั้ง" };
  }
}
