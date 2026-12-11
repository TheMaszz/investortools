import type { PriceProvider } from "./price-provider";
import { tiingoProvider } from "./tiingo";

/**
 * จุดเดียวที่เลือกแหล่งราคารายวัน
 * สลับไป Twelve Data: เขียน providers/twelve-data.ts ให้ตรง PriceProvider แล้วเปลี่ยนค่าที่คืนตรงนี้
 */
export function getPriceProvider(): PriceProvider {
  return tiingoProvider;
}
