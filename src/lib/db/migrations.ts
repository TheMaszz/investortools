import type Database from "better-sqlite3";

/**
 * การเปลี่ยน schema แบบเพิ่มอย่างเดียว (ADD COLUMN) รันซ้ำได้ ไม่แตะข้อมูลเดิม
 * ตารางใหม่ใช้ CREATE TABLE IF NOT EXISTS ใน schema.ts ส่วนคอลัมน์ใหม่ของตารางเดิมต้องมาที่นี่
 * `backfill` รันครั้งเดียวตอนเพิ่มคอลัมน์ เพื่อเติมค่าให้แถวเดิม
 */
const ADDED_COLUMNS: { table: string; column: string; definition: string; backfill?: string }[] = [
  { table: "signals", column: "data_json", definition: "TEXT" },
  { table: "signal_outcomes", column: "benchmark_return_pct", definition: "REAL" },
  { table: "signal_outcomes", column: "start_date", definition: "TEXT" },
  { table: "signal_outcomes", column: "end_date", definition: "TEXT" },
  { table: "news_items", column: "reasons", definition: "TEXT NOT NULL DEFAULT '[]'" },
  {
    table: "holdings",
    column: "asset_type",
    definition: "TEXT NOT NULL DEFAULT 'stock' CHECK (asset_type IN ('stock','etf'))",
    // รายการเดิมที่ผู้ใช้ตั้งกลุ่มเป็น ETF ไว้แล้ว ให้ถือเป็น ETF
    backfill: "UPDATE holdings SET asset_type = 'etf' WHERE lower(trim(sector)) = 'etf'",
  },
  {
    // แยก ETF ตลาดกว้าง (broad) กับ ETF เฉพาะกลุ่ม/ธีม (sector) ใช้คู่กับ asset_type = 'etf'
    // เพิ่มเป็นคอลัมน์ใหม่เพราะ CHECK ของ asset_type แก้ภายหลังไม่ได้โดยไม่สร้างตารางใหม่
    table: "holdings",
    column: "etf_scope",
    definition: "TEXT NOT NULL DEFAULT 'broad' CHECK (etf_scope IN ('broad','sector'))",
  },
];

export function applyMigrations(db: Database.Database): void {
  for (const { table, column, definition, backfill } of ADDED_COLUMNS) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (columns.some((item) => item.name === column)) continue;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    if (backfill) db.exec(backfill);
  }
}
