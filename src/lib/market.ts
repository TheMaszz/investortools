export type MarketPhase = "open" | "pre" | "after" | "closed";

export interface MarketStatus {
  phase: MarketPhase;
  label: string;
  detail: string;
}

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  hour: "numeric",
  minute: "numeric",
  hour12: false,
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

function formatClock(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/**
 * Regular US session in New York time, 09:30 to 16:00 on weekdays.
 * Exchange holidays are not modeled, so the label is a guide and not a calendar.
 */
export function getMarketStatus(now: Date = new Date()): MarketStatus {
  const parts = partsFormatter.formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const minutes = hour * 60 + minute;

  const open = 9 * 60 + 30;
  const close = 16 * 60;

  if (!WEEKDAYS.includes(weekday)) {
    return { phase: "closed", label: "ตลาดปิด", detail: "วันหยุดสุดสัปดาห์" };
  }
  if (minutes >= open && minutes < close) {
    return {
      phase: "open",
      label: "ตลาดเปิด",
      detail: `ปิด ${formatClock(close)} เวลานิวยอร์ก`,
    };
  }
  if (minutes >= 4 * 60 && minutes < open) {
    return {
      phase: "pre",
      label: "ก่อนตลาดเปิด",
      detail: `เปิด ${formatClock(open)} เวลานิวยอร์ก`,
    };
  }
  if (minutes >= close && minutes < 20 * 60) {
    return {
      phase: "after",
      label: "หลังตลาดปิด",
      detail: "ราคาล่าสุดคือราคาปิด",
    };
  }
  return { phase: "closed", label: "ตลาดปิด", detail: "รอเปิดทำการ" };
}
