import { format } from "date-fns";
import { th } from "date-fns/locale";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatUsd(value: number, options?: { compact?: boolean; signed?: boolean }) {
  const text = options?.compact ? usdCompact.format(value) : usd.format(value);
  if (options?.signed && value > 0) return `+${text}`;
  return text;
}

const thb = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const thbCompact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** ยอดบาทโดยประมาณจากยอด USD เช่น "~฿34,500" */
export function formatThb(
  usdValue: number,
  rate: number,
  options?: { compact?: boolean; signed?: boolean },
) {
  const baht = usdValue * rate;
  const formatter = options?.compact ? thbCompact : thb;
  const body = `฿${formatter.format(Math.abs(baht))}`;
  if (Math.round(baht) === 0) return `~${body}`;
  if (baht < 0) return `~−${body}`;
  return options?.signed ? `~+${body}` : `~${body}`;
}

export function formatPct(value: number, options?: { signed?: boolean; digits?: number }) {
  const digits = options?.digits ?? 2;
  const text = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Math.abs(value));
  const sign = value > 0 ? (options?.signed === false ? "" : "+") : value < 0 ? "−" : "";
  return `${sign}${text}%`;
}

export function formatNumber(value: number, digits = 2) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatWeight(value: number) {
  return `${formatNumber(value * 100, 1)}%`;
}

export function formatDate(iso: string) {
  return format(new Date(iso), "d MMM yyyy", { locale: th });
}

export function formatDateLong(iso: string) {
  return format(new Date(iso), "d MMMM yyyy", { locale: th });
}

export function formatFullDate(iso: string) {
  return format(new Date(iso), "EEEEที่ d MMMM yyyy", { locale: th });
}

export function formatDateTime(iso: string) {
  return format(new Date(iso), "d MMM yyyy · HH:mm", { locale: th });
}

export function formatWeekday(iso: string) {
  return format(new Date(iso), "EEEE d MMM", { locale: th });
}

export const EVENT_KIND_LABEL = {
  earnings: "งบ",
  dividend: "ปันผล",
  macro: "มหภาค",
  review: "ทบทวน",
} as const;

export function toneForNumber(value: number) {
  if (value > 0) return "text-positive";
  if (value < 0) return "text-negative";
  return "text-muted-foreground";
}
