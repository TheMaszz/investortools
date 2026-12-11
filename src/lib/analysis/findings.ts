export type FindingTone = "positive" | "negative" | "neutral";

/** ข้อสังเกตจากการคำนวณหนึ่งข้อ key ใช้ผูกกับที่มา (ค่าที่คำนวณ หรือ filing) ตอนสร้างเหตุผล */
export interface Finding {
  key: string;
  tone: FindingTone;
  text: string;
}
