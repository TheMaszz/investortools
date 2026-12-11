import type { AssetType } from "./types";

export const ASSET_TYPES: AssetType[] = ["stock", "etf", "etf_sector"];

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  stock: "หุ้น",
  etf: "ETF ตลาดกว้าง (เช่น VOO, VTI)",
  etf_sector: "ETF เฉพาะกลุ่ม/ธีม (เช่น QQQ, XLK)",
};

export const ASSET_TYPE_SHORT: Record<AssetType, string> = {
  stock: "หุ้น",
  etf: "ETF ตลาดกว้าง",
  etf_sector: "ETF เฉพาะกลุ่ม",
};

/** ETF ทุกแบบไม่มีงบและ P/E ของบริษัท */
export function isEtf(assetType: AssetType): boolean {
  return assetType !== "stock";
}

export function parseAssetType(value: unknown): AssetType {
  return value === "etf" || value === "etf_sector" ? value : "stock";
}
