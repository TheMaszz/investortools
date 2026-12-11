import { z } from "zod";

export const holdingInputSchema = z.object({
  symbol: z
    .string()
    .trim()
    .min(1, "ใส่สัญลักษณ์หุ้น เช่น AAPL")
    .max(12, "สัญลักษณ์ยาวเกินไป")
    .regex(/^[A-Za-z][A-Za-z0-9.]*$/, "ใช้ตัวอักษรหรือตัวเลขเท่านั้น"),
  assetType: z.enum(["stock", "etf", "etf_sector"], { message: "ประเภทสินทรัพย์ไม่ถูกต้อง" }).optional(),
  shares: z.coerce
    .number({ message: "จำนวนหุ้นต้องเป็นตัวเลข" })
    .positive("จำนวนหุ้นต้องมากกว่า 0")
    .max(10_000_000, "จำนวนหุ้นสูงเกินไป"),
  avgCost: z.coerce
    .number({ message: "ต้นทุนต้องเป็นตัวเลข" })
    .min(0, "ต้นทุนต้องไม่ติดลบ")
    .max(10_000_000, "ต้นทุนสูงเกินไป"),
  sector: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => (value ? value : null)),
  account: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => (value ? value : null)),
  openedAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : null)),
  notes: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => (value ? value : null)),
});

export type HoldingInput = z.infer<typeof holdingInputSchema>;

export interface HoldingFormState {
  ok: boolean;
  error?: string;
  message?: string;
}
