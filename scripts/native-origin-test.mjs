#!/usr/bin/env node
/**
 * Regression for the native (Capacitor) origin: the APK WebView loads the app
 * from http://localhost, a different origin than the hub. Verifies that the
 * pairing health check (CORS) + WebSocket connect work cross-origin and that
 * the default host is left empty in the native shell.
 *
 *   node scripts/native-origin-test.mjs
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "web", "dist");
const HUB_PORT = Number(process.env.NATIVE_TEST_HUB_PORT || 8796);
const SHELL_PORT = Number(process.env.NATIVE_TEST_SHELL_PORT || 5196);
const STATE_DIR = path.join(ROOT, ".tmp", "native-origin-state");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  const stale = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
  if (stale?.pid) process.kill(stale.pid, "SIGTERM");
  await sleep(250);
} catch {
  /* none */
}
fs.rmSync(STATE_DIR, { recursive: true, force: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

// Static server pretending to be the Capacitor WebView origin (http://localhost:5196).
const shell = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  let rel = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = path.join(DIST, rel);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => shell.listen(SHELL_PORT, "127.0.0.1", resolve));

const hub = spawn(process.execPath, [path.join(ROOT, "hub", "hub.mjs")], {
  env: { ...process.env, PI_MOBILE_PORT: String(HUB_PORT), PI_MOBILE_STATE_DIR: STATE_DIR },
  stdio: ["ignore", "ignore", "pipe"],
});
let state = null;
for (let i = 0; i < 60; i++) {
  await sleep(120);
  try {
    const res = await fetch(`http://127.0.0.1:${HUB_PORT}/health`);
    if ((await res.json()).service === "pi-mobile-hub") {
      state = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
      break;
    }
  } catch {
    /* retry */
  }
}
if (!state) throw new Error("hub did not start");

// A fake pi session so the sessions screen has something to show after pairing.
const ext = await new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${HUB_PORT}/ext?token=${state.token}`);
  ws.onopen = () => resolve(ws);
  ws.onerror = () => reject(new Error("ext ws error"));
});
ext.send(
  JSON.stringify({
    type: "attach",
    session: {
      id: "native-test-1",
      name: "native-test",
      cwd: "/tmp/pi-mobile-demo/projects/pi-mobile-app",
      model: { provider: "test", id: "test-model", name: "Test Model" },
      thinkingLevel: "low",
      busy: false,
      startedAt: Date.now(),
      hostname: "pi-desktop",
      pid: 1,
    },
    messages: [
      { role: "user", content: "hi", timestamp: Date.now() - 2000 },
      {
        role: "assistant",
        content: [{ type: "text", text: "See [the site](https://example.com/native)." }],
        stopReason: "stop",
        timestamp: Date.now() - 1000,
      },
    ],
  }),
);

const executablePath =
  process.env.CHROME_PATH || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));

// Pretend to be the Capacitor Android WebView (origin http://localhost:5196).
// androidBridge makes @capacitor/core report the android platform; the fake
// PluginHeaders/nativePromise simulate the PiBackground native plugin that is
// compiled into the APK (configure, cursor, openUrl, notify, permission).
await page.addInitScript(() => {
  window.androidBridge = {};
  window.__nativeCalls = [];
  window.__openedLinks = [];
  window.open = (url) => {
    window.__openedLinks.push(String(url || ""));
    return null;
  };
  window.Capacitor = {
    isNativePlatform: () => true,
    PluginHeaders: [
      {
        name: "PiBackground",
        methods: [
          { name: "configure", rtype: "promise" },
          { name: "clear", rtype: "promise" },
          { name: "getCursor", rtype: "promise" },
          { name: "setCursor", rtype: "promise" },
          { name: "openUrl", rtype: "promise" },
          { name: "notify", rtype: "promise" },
          { name: "notificationPermission", rtype: "promise" },
          { name: "requestNotificationPermission", rtype: "promise" },
        ],
      },
    ],
    nativePromise: (pluginName, method, options) => {
      window.__nativeCalls.push({ pluginName, method, options: options || {} });
      if (method === "getCursor") return Promise.resolve({ seq: 0, hasCursor: false });
      if (method === "notificationPermission" || method === "requestNotificationPermission") {
        return Promise.resolve({ granted: true });
      }
      return Promise.resolve({});
    },
  };
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`check failed: ${name} — ${detail}`);
};

try {
  await page.goto(`http://localhost:${SHELL_PORT}/`, { waitUntil: "networkidle" });
  await page.waitForSelector(".pairing-card");
  await sleep(450);
  const hostValue = await page.locator(".field-input:not(.code-input)").inputValue();
  check("native shell leaves the host empty (user fills it)", hostValue === "", JSON.stringify(hostValue));

  // Fill like a user would on the phone and connect against the cross-origin hub.
  await page.locator(".field-input:not(.code-input)").fill(`http://127.0.0.1:${HUB_PORT}`);
  await page.locator(".code-input").fill(state.pairCode);
  await page.locator(".pairing-form .primary-btn").click();
  await page.waitForSelector(".sessions-page", { timeout: 10000 });
  await page.waitForSelector(".session-card", { timeout: 10000 });
  check("cross-origin pairing connects (CORS health + WS)", (await page.locator(".session-card").count()) === 1);

  // Open the session and click the markdown link from the native shell.
  await page.locator(".session-card").first().click();
  await page.waitForSelector(".chat-shell");
  await page.waitForSelector('.md a[href*="example.com"]');
  await page.locator('.md a[href*="example.com"]').first().click();
  await sleep(250);
  const nativeCalls = await page.evaluate(() => window.__nativeCalls || []);
  check(
    "native shell opens markdown links through the native openUrl without leaving the app",
    nativeCalls.some((call) => call.method === "openUrl" && String(call.options.url || "").includes("https://example.com/native")) &&
      page.url().startsWith(`http://localhost:${SHELL_PORT}`),
    JSON.stringify({ nativeCalls, url: page.url() }),
  );
  check(
    "native background watcher is configured and notification permission is requested",
    nativeCalls.some((call) => call.method === "configure" && String(call.options.baseUrl || "").includes(`:${HUB_PORT}`) && call.options.token === state.pairCode) &&
      nativeCalls.some((call) => call.method === "requestNotificationPermission"),
    JSON.stringify(nativeCalls),
  );

  // Simulate the app being hidden in background: a session finishing must post
  // through the native plugin (system notification) and advance the shared cursor.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  });
  ext.send(JSON.stringify({ type: "event", event: { type: "agent_start" } }));
  ext.send(
    JSON.stringify({
      type: "event",
      event: {
        type: "message_end",
        message: {
          role: "assistant",
          content: [{ type: "text", text: "Background reply ready." }],
          stopReason: "stop",
          timestamp: Date.now(),
        },
      },
    }),
  );
  ext.send(JSON.stringify({ type: "event", event: { type: "agent_settled", aborted: false } }));
  let notifyCall = null;
  for (let i = 0; i < 60 && !notifyCall; i++) {
    await sleep(150);
    const calls = await page.evaluate(() => window.__nativeCalls || []);
    notifyCall = calls.find((call) => call.method === "notify");
  }
  check(
    "session finish posts a grouped system notification through the native plugin while hidden",
    Boolean(notifyCall) &&
      String(notifyCall.options.title || "").includes("native-test") &&
      String(notifyCall.options.body || "").includes("Background reply ready") &&
      notifyCall.options.sessionId === "native-test-1" &&
      Number(notifyCall.options.seq) >= 1,
    JSON.stringify(notifyCall),
  );
  const cursorCalls = await page.evaluate(() => (window.__nativeCalls || []).filter((call) => call.method === "setCursor"));
  check("notification cursor is shared with the background watcher", cursorCalls.some((call) => Number(call.options.seq) >= 1), JSON.stringify(cursorCalls));
  const foregroundPng = fs
    .readFileSync(path.join(ROOT, "native", "android", "app", "src", "main", "res", "mipmap-xxxhdpi", "ic_launcher_foreground.png"))
    .toString("base64");
  const foreground = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return {
      canvas: canvas.width,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
      centerX: (minX + maxX + 1) / 2,
      centerY: (minY + maxY + 1) / 2,
    };
  }, foregroundPng);
  const safeZone = (foreground.canvas * 66) / 108;
  check(
    "adaptive launcher foreground sits centered inside Android's 66dp safe zone",
    foreground.width <= safeZone &&
      foreground.height <= safeZone &&
      Math.abs(foreground.centerX - foreground.canvas / 2) <= 1.5 &&
      Math.abs(foreground.centerY - foreground.canvas / 2) <= 1.5,
    JSON.stringify({ ...foreground, safeZone }),
  );
  check("no CORS/console errors in the native-origin flow", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
  ext.close();
  hub.kill("SIGTERM");
  shell.close();
  await sleep(200);
}
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
