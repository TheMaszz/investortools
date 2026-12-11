import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextDir = path.join(root, ".next");
const standaloneDir = path.join(nextDir, "standalone");
const standaloneServer = path.join(standaloneDir, "server.js");

function log(message) {
  console.log(`[prepare-electron] ${message}`);
}

function fail(message) {
  console.error(`\n[prepare-electron] ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(standaloneServer)) {
  fail(
    'ไม่พบ .next/standalone/server.js — รัน "npm run build" ก่อน\n' +
      'และตรวจว่า next.config.ts มี output: "standalone"'
  );
}

function copyIntoStandalone(source, destination, label) {
  if (!fs.existsSync(source)) {
    log(`ข้าม ${label}: ไม่พบ ${path.relative(root, source)}`);
    return;
  }
  fs.rmSync(destination, { recursive: true, force: true });
  fs.cpSync(source, destination, { recursive: true, force: true });
  log(`คัดลอก ${label} → ${path.relative(root, destination)}`);
}

// Next standalone does not copy these folders by default.
copyIntoStandalone(path.join(root, "public"), path.join(standaloneDir, "public"), "public");
copyIntoStandalone(
  path.join(nextDir, "static"),
  path.join(standaloneDir, ".next", "static"),
  ".next/static"
);

// Never ship local secrets inside the installer. The runtime reads
// %APPDATA%\InvestorTools\.env instead (created from env.example).
const envFiles = [".env", ".env.local", ".env.production", ".env.production.local"];
for (const name of envFiles) {
  const file = path.join(standaloneDir, name);
  if (fs.existsSync(file)) {
    fs.rmSync(file, { force: true });
    log(`ลบ ${path.relative(root, file)} ออกจากแพ็กเกจ (เก็บความลับไว้ในเครื่อง)`);
  }
}

const envExample = path.join(root, ".env.example");
if (fs.existsSync(envExample)) {
  fs.copyFileSync(envExample, path.join(standaloneDir, "env.example"));
  log("คัดลอก env.example สำหรับสร้างไฟล์ตั้งค่าครั้งแรก");
}

// The build can trace the local SQLite file (created while prerendering)
// into standalone/data. Never ship a real portfolio in the installer.
const tracedData = path.join(standaloneDir, "data");
if (fs.existsSync(tracedData)) {
  fs.rmSync(tracedData, { recursive: true, force: true });
  log("ลบ standalone/data ออกจากแพ็กเกจ (ฐานข้อมูลจริงอยู่ใน %APPDATA%)");
}

// better-sqlite3 ships prebuilt N-API binaries. Make sure the traced
// standalone output really contains one, otherwise copy the package.
const sourceSqlite = path.join(root, "node_modules", "better-sqlite3");
const bundledSqlite = path.join(standaloneDir, "node_modules", "better-sqlite3");
const prebuilt = path.join(bundledSqlite, "prebuilds", `${process.platform}-${process.arch}.node`);
const compiled = path.join(bundledSqlite, "build", "Release", "better_sqlite3.node");

if (!fs.existsSync(sourceSqlite)) {
  fail("ไม่พบ better-sqlite3 ใน node_modules — รัน npm install ก่อน");
}

if (!fs.existsSync(bundledSqlite) || (!fs.existsSync(prebuilt) && !fs.existsSync(compiled))) {
  fs.rmSync(bundledSqlite, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(bundledSqlite), { recursive: true });
  fs.cpSync(sourceSqlite, bundledSqlite, { recursive: true, force: true });
  log("คัดลอก better-sqlite3 (native binding) เข้า standalone ด้วย");
} else {
  log("better-sqlite3 พร้อมใช้ใน standalone");
}

function findLinks(dir, found = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    let stats;
    try {
      stats = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (stats.isSymbolicLink()) {
      found.push(full);
      continue;
    }
    if (entry.isDirectory()) findLinks(full, found);
  }
  return found;
}

// Next may emit junctions with absolute targets (Windows). Replace them
// with real copies so the packaged app works after being moved/installed.
const links = findLinks(standaloneDir);
for (const link of links) {
  const target = fs.realpathSync(link);
  if (target.startsWith(path.resolve(link) + path.sep)) continue;
  const stats = fs.statSync(target);
  fs.rmSync(link, { recursive: true, force: true });
  if (stats.isDirectory()) {
    fs.cpSync(target, link, { recursive: true, force: true });
  } else {
    fs.copyFileSync(target, link);
  }
  log(`แปลง symlink เป็นไฟล์จริง: ${path.relative(standaloneDir, link)}`);
}

log("พร้อมแพ็กเกจด้วย electron-builder");
