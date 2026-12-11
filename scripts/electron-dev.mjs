import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const electronBinary = require("electron");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.INVESTORTOOLS_DEV_PORT) || 3000;
const origin = `http://127.0.0.1:${port}`;
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

let nextProcess = null;
let electronProcess = null;
let shuttingDown = false;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probe() {
  try {
    const response = await fetch(`${origin}/api/health`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) return false;
    const body = await response.text();
    return body.includes('"database"');
  } catch {
    return false;
  }
}

async function waitForNext(timeoutMs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (nextProcess && nextProcess.exitCode !== null) {
      throw new Error(`next dev หยุดทำงาน (exit ${nextProcess.exitCode})`);
    }
    if (await probe()) return true;
    await sleep(400);
  }
  return false;
}

function killTree(child) {
  if (!child || child.killed || child.pid == null) return;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // already gone
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  killTree(electronProcess);
  killTree(nextProcess);
  process.exit(exitCode);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
process.on("exit", () => {
  killTree(nextProcess);
});

async function main() {
  const alreadyRunning = await probe();

  if (alreadyRunning) {
    console.log(`[electron-dev] ใช้ next dev ที่เปิดอยู่แล้วที่ ${origin}`);
  } else {
    console.log(`[electron-dev] เริ่ม next dev ที่ ${origin}`);
    nextProcess = spawn(process.execPath, [nextBin, "dev", "-p", String(port), "-H", "127.0.0.1"], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1" },
    });

    const ready = await waitForNext(120_000);
    if (!ready) {
      console.error("[electron-dev] next dev ไม่พร้อมภายใน 2 นาที");
      shutdown(1);
      return;
    }
  }

  console.log("[electron-dev] เปิดหน้าต่าง Electron");
  electronProcess = spawn(electronBinary, ["."], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      INVESTORTOOLS_DEV_URL: origin,
      ELECTRON_ENABLE_LOGGING: process.env.ELECTRON_ENABLE_LOGGING ?? "",
    },
  });

  electronProcess.on("exit", (code) => {
    console.log(`[electron-dev] ปิด Electron (code ${code ?? 0})`);
    shutdown(0);
  });
}

main().catch((error) => {
  console.error("[electron-dev]", error?.message ?? error);
  shutdown(1);
});
