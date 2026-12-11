export type NavGroupId = "analysis" | "track" | "system";

export interface NavItem {
  href: string;
  label: string;
  description: string;
  group: NavGroupId;
  /** Items shown in the mobile bottom bar. Others live in the more menu. */
  primary?: boolean;
  badge?: string;
}

export const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: "analysis", label: "วิเคราะห์" },
  { id: "track", label: "ติดตาม" },
  { id: "system", label: "ระบบ" },
];

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "ภาพรวม",
    description: "พอร์ตและสัญญาณวันนี้",
    group: "analysis",
    primary: true,
  },
  {
    href: "/portfolio",
    label: "พอร์ต",
    description: "ถืออะไร ต้นทุนเท่าไร",
    group: "analysis",
    primary: true,
  },
  {
    href: "/morning",
    label: "สรุปเช้า",
    description: "อะไรเปลี่ยนจากเมื่อวาน",
    group: "analysis",
    primary: true,
  },
  {
    href: "/risk",
    label: "ความเสี่ยง",
    description: "กระจุกตัวและปฏิทิน",
    group: "analysis",
    primary: true,
  },
  {
    href: "/journal",
    label: "สมุดสัญญาณ",
    description: "ย้อนดูว่ากฎไหนแม่น",
    group: "track",
  },
  {
    href: "/watchlist",
    label: "รายการจับตา",
    description: "หุ้นที่รอจังหวะ",
    group: "track",
    badge: "เร็วๆ นี้",
  },
  {
    href: "/settings",
    label: "ตั้งค่า",
    description: "AI น้ำหนัก และข้อมูล",
    group: "system",
  },
];

export function isNavItemActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Tickers belong to the portfolio section, so the portfolio tab stays lit. */
export function isNavItemActiveForPath(href: string, pathname: string): boolean {
  if (href === "/portfolio" && pathname.startsWith("/tickers/")) return true;
  return isNavItemActive(href, pathname);
}
