const { app, BrowserWindow } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

function loadEnvFile() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const PORT = process.env.PORT || "4173";
const HOST = process.env.HOST || "127.0.0.1";
const CLIENT_HOST = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
const APP_URL = `http://${CLIENT_HOST}:${PORT}`;

let serverProcess;
let mainWindow;

function startServer() {
  const serverPath = path.join(__dirname, "..", "backend", "server.js");
  serverProcess = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      HOST,
      PORT,
    },
    stdio: "inherit",
  });
}

function pingServer() {
  return new Promise((resolve) => {
    const req = http.get(`${APP_URL}/api/health`, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });

    req.on("error", () => resolve(false));
    req.setTimeout(500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await pingServer()) return true;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: "StartupOS Boardroom",
    backgroundColor: "#101519",
    autoHideMenuBar: true,
  });
}

async function boot() {
  startServer();
  createWindow();

  mainWindow.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`
        <body style="margin:0;background:#101519;color:#f7fbff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;display:grid;place-items:center;height:100vh">
          <main style="text-align:center">
            <h1 style="margin:0 0 8px;font-size:42px">StartupOS</h1>
            <p style="margin:0;color:#bed0d7">Starting the boardroom...</p>
          </main>
        </body>
      `),
  );

  if (await waitForServer()) {
    await mainWindow.loadURL(APP_URL);
  } else {
    await mainWindow.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(`
          <body style="margin:0;background:#101519;color:#f7fbff;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;display:grid;place-items:center;height:100vh">
            <main style="max-width:560px;text-align:center">
              <h1 style="margin:0 0 8px;font-size:42px">StartupOS could not start</h1>
              <p style="margin:0;color:#bed0d7;line-height:1.45">The desktop shell could not reach ${APP_URL}. Check the terminal for the backend error, then run npm run desktop again.</p>
            </main>
          </body>
        `),
    );
  }
}

app.whenReady().then(boot);

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) boot();
});

app.on("window-all-closed", () => {
  if (serverProcess) serverProcess.kill();
  if (process.platform !== "darwin") app.quit();
});
