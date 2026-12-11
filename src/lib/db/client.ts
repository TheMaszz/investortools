import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { applyMigrations } from "./migrations";
import { SCHEMA_SQL } from "./schema";

let instance: Database.Database | null = null;

export function getDatabasePath() {
  return process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "investortools.db");
}

export function getDb(): Database.Database {
  if (instance) return instance;

  const file = getDatabasePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(SCHEMA_SQL);
  applyMigrations(db);

  instance = db;
  return db;
}

export function closeDb() {
  instance?.close();
  instance = null;
}
