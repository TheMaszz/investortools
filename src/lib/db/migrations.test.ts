import assert from "node:assert/strict";
import { test } from "node:test";
import Database from "better-sqlite3";
import { applyMigrations } from "@/lib/db/migrations";
import { SCHEMA_SQL } from "@/lib/db/schema";

function columns(db: Database.Database, table: string) {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
}

test("migration เพิ่มคอลัมน์ใหม่โดยข้อมูลเดิมครบ และรันซ้ำได้", () => {
  const db = new Database(":memory:");
  db.exec(SCHEMA_SQL);

  db.prepare(
    `INSERT INTO signals (symbol, as_of, action, confidence, entry_reasons, risk_reasons, summary)
     VALUES ('OLD', '2026-01-02T00:00:00Z', 'hold', 60, '["เหตุผลเดิม"]', '[]', 'สัญญาณเดิม')`,
  ).run();
  db.prepare(
    `INSERT INTO signal_outcomes (signal_id, horizon_days, checked_at, price, return_pct)
     VALUES (1, 30, '2026-02-01T00:00:00Z', 101.5, 1.5)`,
  ).run();
  db.prepare(
    `INSERT INTO news_items (symbol, published_at, source, headline) VALUES ('OLD', '2026-01-01T00:00:00Z', 'X', 'หัวข่าวเดิม')`,
  ).run();

  assert.ok(!columns(db, "signals").includes("data_json"));

  applyMigrations(db);
  applyMigrations(db);

  assert.ok(columns(db, "signals").includes("data_json"));
  for (const column of ["benchmark_return_pct", "start_date", "end_date"]) {
    assert.ok(columns(db, "signal_outcomes").includes(column), column);
  }
  assert.ok(columns(db, "news_items").includes("reasons"));

  const signal = db.prepare("SELECT * FROM signals").get() as Record<string, unknown>;
  assert.equal(signal.summary, "สัญญาณเดิม");
  assert.equal(signal.entry_reasons, '["เหตุผลเดิม"]');
  assert.equal(signal.data_json, null);

  const outcome = db.prepare("SELECT * FROM signal_outcomes").get() as Record<string, unknown>;
  assert.equal(outcome.return_pct, 1.5);
  assert.equal(outcome.benchmark_return_pct, null);

  const news = db.prepare("SELECT * FROM news_items").get() as Record<string, unknown>;
  assert.equal(news.headline, "หัวข่าวเดิม");
  assert.equal(news.reasons, "[]");

  db.close();
});

test("migration เพิ่ม asset_type ให้ holdings: เดิมเป็น stock, กลุ่ม ETF กลายเป็น etf, รันซ้ำไม่ทับค่าที่ตั้งเอง", () => {
  const db = new Database(":memory:");
  db.exec(SCHEMA_SQL);
  const insert = db.prepare("INSERT INTO holdings (symbol, shares, avg_cost, sector) VALUES (?, 1, 10, ?)");
  insert.run("NVDA", "Technology");
  insert.run("VOO", "ETF");
  insert.run("NOSECTOR", null);

  assert.ok(!columns(db, "holdings").includes("asset_type"));
  applyMigrations(db);

  const types = Object.fromEntries(
    (db.prepare("SELECT symbol, asset_type FROM holdings").all() as { symbol: string; asset_type: string }[]).map(
      (row) => [row.symbol, row.asset_type],
    ),
  );
  assert.deepEqual(types, { NVDA: "stock", VOO: "etf", NOSECTOR: "stock" });

  db.prepare("UPDATE holdings SET asset_type = 'stock' WHERE symbol = 'VOO'").run();
  applyMigrations(db);
  assert.equal((db.prepare("SELECT asset_type FROM holdings WHERE symbol = 'VOO'").get() as { asset_type: string }).asset_type, "stock");

  assert.throws(() => db.prepare("UPDATE holdings SET asset_type = 'bond' WHERE symbol = 'NVDA'").run());
  assert.throws(() => db.prepare("UPDATE holdings SET etf_scope = 'other' WHERE symbol = 'NVDA'").run());
  db.close();
});

test("migration เพิ่ม etf_scope: ค่าเริ่มต้น broad และใช้ได้กับฐานที่เพิ่ม asset_type ไปแล้ว", () => {
  const db = new Database(":memory:");
  db.exec(SCHEMA_SQL);
  // จำลองฐานข้อมูลที่ถูก migrate asset_type ไปแล้วแต่ยังไม่มี etf_scope
  db.exec("ALTER TABLE holdings ADD COLUMN asset_type TEXT NOT NULL DEFAULT 'stock' CHECK (asset_type IN ('stock','etf'))");
  db.prepare("INSERT INTO holdings (symbol, asset_type, shares, avg_cost, sector) VALUES ('VOO', 'etf', 1, 10, 'ETF')").run();

  applyMigrations(db);

  assert.ok(columns(db, "holdings").includes("etf_scope"));
  assert.equal((db.prepare("SELECT etf_scope FROM holdings").get() as { etf_scope: string }).etf_scope, "broad");
  db.close();
});

test("index แคชของ analyses ถูกสร้างตาม schema", () => {
  const db = new Database(":memory:");
  db.exec(SCHEMA_SQL);
  const indexes = db.prepare("PRAGMA index_list('analyses')").all() as { name: string }[];
  assert.ok(indexes.some((index) => index.name === "idx_analyses_kind_hash"));
  db.close();
});
