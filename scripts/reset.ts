import { closeDb, getDb } from "../src/lib/db/client";

const TABLES = [
  "signal_outcomes",
  "signals",
  "news_items",
  "news_digests",
  "daily_briefs",
  "calendar_events",
  "analyses",
  "job_runs",
  "quotes",
  "holdings",
  "app_settings",
];

function main() {
  const db = getDb();
  const wipe = db.transaction(() => {
    for (const table of TABLES) {
      db.prepare(`DELETE FROM ${table}`).run();
    }
    db.prepare("DELETE FROM sqlite_sequence").run();
  });

  wipe();
  closeDb();
  console.log("ล้างข้อมูลในฐานข้อมูลแล้ว");
  console.log("เพิ่มข้อมูลตัวอย่างใหม่ได้ด้วย npm run db:seed");
}

main();
