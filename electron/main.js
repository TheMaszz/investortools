"use strict";

const { app, BrowserWindow, Menu, dialog, nativeTheme, screen, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const APP_ID = "com.investortools.desktop";
const APP_NAME = "InvestorTools";
const DEV_URL = process.env.INVESTORTOOLS_DEV_URL || "";
const IS_DEV = Boolean(DEV_URL);
const PREFERRED_PORT = Number(process.env.INVESTORTOOLS_APP_PORT) || 38471;
const STARTUP_TIMEOUT_MS = 120_000;
const MAX_LOG_BYTES = 5 * 1024 * 1024;

const userDataDir = app.getPath("userData");
const isPackaged = app.isPackaged;
// Unpackaged runs (development / `electron .`) keep using the repo's .env
// and data folder; the packaged app uses the Windows user profile.
const dataDir = isPackaged ? path.join(userDataDir, "data") : path.join(__dirname, "..", "data");
const envPath = isPackaged ? path.join(userDataDir, ".env") : path.join(__dirname, "..", ".env");
const logDir = path.join(userDataDir, "logs");
const logPath = path.join(logDir, "server.log");
const windowStatePath = path.join(userDataDir, "window-state.json");
const databaseFile = path.join(dataDir, "investortools.db");

let mainWindow = null;
let serverProcess = null;
let serverOrigin = DEV_URL;
let serverLog = null;
let serverOutputTail = [];
let quitting = false;
let serverReady = false;

/* ------------------------------------------------------------------ */
/* Paths and env                                                      */
/* ------------------------------------------------------------------ */

function getServerDir() {
  if (process.env.INVESTORTOOLS_SERVER_DIR) {
    return path.resolve(process.env.INVESTORTOOLS_SERVER_DIR);
  }
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "server");
  }
  // Unpackaged run (`electron .` after `npm run electron:prepare`)
  return path.join(__dirname, "..", ".next", "standalone");
}

function parseEnv(text) {
  const values = {};
  for (const rawLine of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function readEnvFile(file) {
  try {
    return parseEnv(fs.readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

function ensureUserEnv() {
  // packaged: %APPDATA%\InvestorTools\.env
  // dev/unpackaged: <repo>\.env, otherwise a sibling of .env.example
  if (fs.existsSync(envPath)) return;
  let template = "";
  try {
    template = fs.readFileSync(path.join(getServerDir(), "env.example"), "utf8");
  } catch {
    try {
      template = fs.readFileSync(path.join(__dirname, "..", ".env.example"), "utf8");
    } catch {
      template = "";
    }
  }
  const header = [
    "# ไฟล์ตั้งค่า InvestorTools (แก้แล้วรีสตาร์ทแอป)",
    `# ตำแหน่งไฟล์: ${envPath}`,
    "# ค่า DATABASE_PATH ถูกกำหนดโดยแอปอัตโนมัติ ไม่ต้องแก้",
    "",
    "",
  ].join("\n");
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, header + template, "utf8");
}

function serverEnvironment(port) {
  const base = isPackaged
    ? readEnvFile(envPath)
    : { ...readEnvFile(path.join(__dirname, "..", ".env.local")), ...readEnvFile(envPath) };

  const env = {
    ...process.env,
    ...base,
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    HOSTNAME: "127.0.0.1",
    PORT: String(port),
    // Keep the database outside the (read-only) app bundle.
    DATABASE_PATH: databaseFile,
  };
  delete env.INVESTORTOOLS_DEV_URL;
  delete env.INVESTORTOOLS_SERVER_DIR;
  return env;
}

/* ------------------------------------------------------------------ */
/* Server lifecycle                                                   */
/* ------------------------------------------------------------------ */

function appendTail(chunk) {
  const text = chunk.toString("utf8");
  serverOutputTail.push(text);
  while (serverOutputTail.join("").length > 8000) serverOutputTail.shift();
  if (serverLog) serverLog.write(text);
}

function openServerLog() {
  fs.mkdirSync(logDir, { recursive: true });
  try {
    const stats = fs.statSync(logPath);
    if (stats.size > MAX_LOG_BYTES) {
      fs.rmSync(`${logPath}.1`, { force: true });
      fs.renameSync(logPath, `${logPath}.1`);
    }
  } catch {
    // first run, nothing to rotate
  }
  serverLog = fs.createWriteStream(logPath, { flags: "a" });
}

function listenOnce(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.unref();
    probe.once("error", () => resolve(null));
    probe.once("listening", () => {
      const actual = probe.address().port;
      probe.close(() => resolve(actual));
    });
    probe.listen(port, "127.0.0.1");
  });
}

async function pickPort() {
  const preferred = await listenOnce(PREFERRED_PORT);
  if (preferred) return preferred;
  const fallback = await listenOnce(0);
  if (!fallback) throw new Error("ไม่พอร์ตว่างให้เซิร์ฟเวอร์ในเครื่อง");
  return fallback;
}

function checkHealth(origin) {
  return new Promise((resolve) => {
    const request = http.get(`${origin}/api/health`, { timeout: 2500 }, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
    request.on("error", () => resolve(false));
  });
}

async function waitForServer(origin, child) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < STARTUP_TIMEOUT_MS) {
    if (child.exitCode !== null) {
      throw new Error(`เซิร์ฟเวอร์ในเครื่องหยุดทำงาน (exit ${child.exitCode})`);
    }
    if (await checkHealth(origin)) return;
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  throw new Error("เซิร์ฟเวอร์ในเครื่องไม่ตอบสนองภายใน 2 นาที");
}

async function startServer() {
  const serverDir = getServerDir();
  const serverEntry = path.join(serverDir, "server.js");
  if (!fs.existsSync(serverEntry)) {
    throw new Error(
      `ไม่พบไฟล์เซิร์ฟเวอร์:\n${serverEntry}\n\nรัน "npm run electron:prepare" ก่อนเปิดแอป`
    );
  }

  fs.mkdirSync(dataDir, { recursive: true });
  ensureUserEnv();
  openServerLog();

  const port = await pickPort();
  const origin = `http://127.0.0.1:${port}`;
  const env = serverEnvironment(port);

  appendTail(`[electron] starting server on ${origin}\n[electron] cwd: ${serverDir}\n`);

  const child = spawn(process.execPath, [serverEntry], {
    cwd: serverDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  serverProcess = child;
  child.stdout.on("data", appendTail);
  child.stderr.on("data", appendTail);

  child.on("exit", (code, signal) => {
    serverProcess = null;
    appendTail(`\n[electron] server exited code=${code} signal=${signal}\n`);
    // Startup failures are reported by waitForServer()/loadApp().
    if (quitting || !serverReady) return;
    const detail = `เซิร์ฟเวอร์ในเครื่องหยุดทำงาน (code ${code ?? "?"}).\n\nดูรายละเอียดใน:\n${logPath}`;
    dialog.showMessageBox({
      type: "error",
      title: APP_NAME,
      message: "เซิร์ฟเวอร์ในเครื่องหยุดทำงาน",
      detail,
      buttons: ["ปิดแอป"],
    }).finally(() => app.quit());
  });

  await waitForServer(origin, child);
  serverReady = true;
  serverOrigin = origin;
  appendTail(`[electron] server ready at ${origin}\n`);
  return origin;
}

function stopServer() {
  const child = serverProcess;
  serverProcess = null;
  if (!child) return;
  try {
    if (process.platform === "win32" && child.pid) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } else {
      child.kill("SIGTERM");
    }
  } catch {
    // already gone
  }
  try {
    serverLog?.end();
  } catch {
    // ignore
  }
}

/* ------------------------------------------------------------------ */
/* Window                                                             */
/* ------------------------------------------------------------------ */

function readWindowState() {
  const fallback = { width: 1440, height: 900, maximized: false };
  try {
    const state = JSON.parse(fs.readFileSync(windowStatePath, "utf8"));
    if (typeof state.width !== "number" || typeof state.height !== "number") {
      return fallback;
    }
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      const x = typeof state.x === "number" ? state.x : area.x;
      const y = typeof state.y === "number" ? state.y : area.y;
      return (
        x < area.x + area.width &&
        y < area.y + area.height &&
        x + state.width > area.x &&
        y + state.height > area.y
      );
    });
    return visible ? state : { ...fallback, maximized: Boolean(state.maximized) };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  try {
    const state = { ...win.getNormalBounds(), maximized: win.isMaximized() };
    fs.writeFileSync(windowStatePath, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // not critical
  }
}

function sameOrigin(url) {
  try {
    return new URL(url).origin === new URL(serverOrigin).origin;
  } catch {
    return false;
  }
}

function openExternal(url) {
  if (/^https?:/i.test(url)) {
    shell.openExternal(url).catch(() => {});
  }
}

function createWindow() {
  const state = readWindowState();
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.max(1024, Math.min(state.width, area.width - 40));
  const height = Math.max(640, Math.min(state.height, area.height - 40));
  const x = typeof state.x === "number" ? state.x : Math.round(area.x + (area.width - width) / 2);
  const y = typeof state.y === "number" ? state.y : Math.round(area.y + (area.height - height) / 2);

  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });

  mainWindow = win;

  win.once("ready-to-show", () => {
    if (state.maximized) win.maximize();
    win.show();
  });

  win.on("close", () => saveWindowState(win));
  win.on("closed", () => {
    mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!sameOrigin(url)) openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!sameOrigin(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });

  win.webContents.on("will-attach-webview", (event) => event.preventDefault());

  win.webContents.on("before-input-event", (event, input) => {
    if (!IS_DEV) return;
    if (input.type === "keyDown" && input.key === "F12") {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  win.loadFile(path.join(__dirname, "splash.html"));
  return win;
}

async function loadApp() {
  const win = mainWindow;
  if (!win) return;
  let origin = DEV_URL;
  if (!IS_DEV) {
    origin = await startServer();
  } else {
    serverOrigin = DEV_URL;
    appendTail(`[electron] dev mode, using ${DEV_URL}\n`);
  }
  if (quitting || win.isDestroyed()) return;
  await win.loadURL(origin).catch((error) => {
    appendTail(`[electron] loadURL failed: ${error?.message ?? error}\n`);
  });
}

/* ------------------------------------------------------------------ */
/* Menu                                                               */
/* ------------------------------------------------------------------ */

function openDataFolder() {
  fs.mkdirSync(dataDir, { recursive: true });
  shell.openPath(dataDir);
}

function openEnvFile() {
  ensureUserEnv();
  shell.openPath(envPath);
}

function restartApp() {
  app.relaunch();
  quitApp();
}

function quitApp() {
  quitting = true;
  stopServer();
  app.quit();
}

function showAbout() {
  dialog.showMessageBox({
    type: "info",
    title: `เกี่ยวกับ ${APP_NAME}`,
    message: `${APP_NAME} ${app.getVersion()}`,
    detail: [
      "แดชบอร์ดวิเคราะห์หุ้นส่วนตัว (read-only)",
      "",
      `โฟลเดอร์ข้อมูล: ${dataDir}`,
      `ฐานข้อมูล: ${databaseFile}`,
      `ไฟล์ตั้งค่า: ${envPath}`,
      `บันทึกเซิร์ฟเวอร์: ${logPath}`,
      "",
      "Electron " + process.versions.electron,
    ].join("\n"),
    buttons: ["ปิด"],
  });
}

function buildMenu() {
  const viewItems = [
    { role: "resetZoom", label: "ขนาดปกติ" },
    { role: "zoomIn", label: "ขยาย" },
    { role: "zoomOut", label: "ย่อ" },
    { type: "separator" },
    { role: "togglefullscreen", label: "เต็มจอ" },
  ];
  if (IS_DEV) {
    viewItems.unshift(
      { role: "reload", label: "รีโหลด" },
      { role: "toggleDevTools", label: "Developer Tools" },
      { type: "separator" }
    );
  }

  const template = [
    {
      label: "ไฟล์",
      submenu: [
        { label: "เปิดโฟลเดอร์ข้อมูล", click: openDataFolder },
        { label: "แก้ไขไฟล์ตั้งค่า (.env)", click: openEnvFile },
        { type: "separator" },
        { label: "รีสตาร์ทแอป", click: restartApp },
        { label: "ออก", click: quitApp },
      ],
    },
    { label: "มุมมอง", submenu: viewItems },
    {
      label: "ช่วยเหลือ",
      submenu: [
        {
          label: "โฟลเดอร์บันทึก (logs)",
          click: () => {
            fs.mkdirSync(logDir, { recursive: true });
            shell.openPath(logDir);
          },
        },
        { label: `เกี่ยวกับ ${APP_NAME}`, click: showAbout },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ */
/* App lifecycle                                                      */
/* ------------------------------------------------------------------ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on("before-quit", () => {
    quitting = true;
    stopServer();
  });

  app.on("window-all-closed", () => {
    quitApp();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId(APP_ID);
    nativeTheme.themeSource = "dark";
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
      callback(false);
    });

    buildMenu();
    createWindow();

    try {
      await loadApp();
    } catch (error) {
      appendTail(`[electron] startup failed: ${error?.stack ?? error}\n`);
      dialog.showErrorBox(
        `${APP_NAME} เปิดไม่สำเร็จ`,
        `${error?.message ?? error}\n\nดูรายละเอียดใน:\n${logPath}`
      );
      quitApp();
    }
  });
}
