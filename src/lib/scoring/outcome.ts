import type { SignalAction } from "@/lib/domain/types";

/**
 * A buy or hold call is right when the price rose afterwards. A trim or sell
 * call is right when the price fell. Zero change counts as a miss either way.
 */
export function isHit(action: SignalAction, returnPct: number): boolean {
  return action === "trim" || action === "sell" ? returnPct < 0 : returnPct > 0;
}
