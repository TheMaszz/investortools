/** ตัวช่วยวันที่แบบ YYYY-MM-DD คำนวณเป็น UTC ล้วน ไม่ขึ้นกับ timezone เครื่อง */

const DAY_MS = 86_400_000;

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toUtcMs(isoDate: string): number {
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function addDays(isoDate: string, days: number): string {
  return toIsoDate(new Date(toUtcMs(isoDate) + days * DAY_MS));
}

export function addYears(isoDate: string, years: number): string {
  const date = new Date(toUtcMs(isoDate));
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return toIsoDate(date);
}

/** จำนวนวันปฏิทินจาก a ถึง b (b - a) */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** จำนวนวันทำการ (จันทร์ถึงศุกร์) ในช่วง (from, to] ไม่รู้จักวันหยุดตลาด */
export function weekdaysAfter(from: string, to: string): number {
  const total = diffDays(from, to);
  let count = 0;
  for (let offset = 1; offset <= total; offset += 1) {
    const day = new Date(toUtcMs(from) + offset * DAY_MS).getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}
