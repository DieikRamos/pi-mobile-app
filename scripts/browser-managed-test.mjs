#!/usr/bin/env node
/**
 * Browser end-to-end for hub-managed sessions:
 * drives the real UI in mobile Chrome against a real pi hub + real model.
 *   - creates a session from the "Nova sessão" sheet
 *   - sends a prompt and waits for the real streamed reply
 *   - answers real extension dialogs (confirm → select → input) from the phone UI
 *   - closes the managed session from the drawer
 *
 *   node scripts/browser-managed-test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.BROWSER_E2E_PORT || 8797);
const STATE_DIR = path.join(ROOT, ".tmp", "browser-e2e-state");
const WORKSPACE = path.join(ROOT, ".tmp", "browser-e2e-ws");
const SHOTS = path.join(ROOT, "docs", "screens");
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

try {
  const stale = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
  if (stale?.pid) process.kill(stale.pid, "SIGTERM");
  await sleep(250);
} catch {
  /* none */
}
fs.rmSync(STATE_DIR, { recursive: true, force: true });
fs.rmSync(WORKSPACE, { recursive: true, force: true });
fs.mkdirSync(WORKSPACE, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const askExtensionPath = path.join(ROOT, ".tmp", "browser-e2e-ask-extension.ts");
fs.writeFileSync(
  askExtensionPath,
  `import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerCommand("asktest", {
    description: "Triggers confirm, select and input dialogs",
    handler: async (_args, ctx) => {
      const ok = await ctx.ui.confirm("Permitir deploy?", "Publicar em produção agora?");
      const env = await ctx.ui.select("Ambiente", ["staging", "production"]);
      const note = await ctx.ui.input("Observação", "opcional");
      ctx.ui.notify(\`confirm=\${ok} select=\${env} input=\${note}\`, "info");
    },
  });
}
`,
);

const pi = spawn("pi", ["--mode", "rpc", "--no-session", "-e", path.join(ROOT, "extension", "index.ts")], {
  cwd: WORKSPACE,
  env: {
    ...process.env,
    PI_MOBILE_STATE_DIR: STATE_DIR,
    PI_MOBILE_PORT: String(PORT),
    PI_MOBILE_EXTRA_EXTENSION: askExtensionPath,
  },
  stdio: ["pipe", "pipe", "pipe"],
});
pi.stdout.on("data", () => {});
let piStderr = "";
pi.stderr.on("data", (chunk) => {
  piStderr += chunk.toString();
});

let browser = null;
let hubPid = null;
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`check failed: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function cleanup() {
  try {
    await browser?.close();
  } catch {
    /* ignore */
  }
  try {
    pi.kill("SIGTERM");
  } catch {
    /* ignore */
  }
  try {
    if (hubPid) process.kill(hubPid, "SIGTERM");
  } catch {
    /* ignore */
  }
}

try {
  let state = null;
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    try {
      const res = await fetch(`${BASE}/health`);
      const data = await res.json();
      if (data.service === "pi-mobile-hub") {
        state = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
        hubPid = state.pid;
        break;
      }
    } catch {
      /* retry */
    }
  }
  check("hub is up", Boolean(state), piStderr.slice(-300));

  const executablePath =
    process.env.CHROME_PATH || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
  browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "pt-BR",
    colorScheme: "dark",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(String(err)));
  const shot = async (name) => {
    await page.screenshot({ path: path.join(SHOTS, name) });
    console.log("📸", name);
  };

  // 1. Pair and open the "Nova sessão" sheet.
  await page.goto(`${BASE}/#pair=${state.pairCode}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".sessions-page");
  await page.locator(".new-session-btn").click();
  await page.waitForSelector(".sheet");
  await page.locator(".sheet input.mono").fill(WORKSPACE);
  await page.locator(".sheet input:not(.mono)").fill("browser-e2e");
  await page.locator(".sheet .primary-btn").click();

  // 2. The managed session starts and opens in the chat.
  await page.waitForSelector(".chat-shell", { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "browser-e2e", null, { timeout: 30000 });
  await page.waitForSelector(".chat-empty", { timeout: 15000 });
  await sleep(300);
  await shot("12-managed-session.png");
  check("new session starts from the phone and opens", (await page.locator(".topbar-name").innerText()) === "browser-e2e");

  // 3. Real prompt roundtrip.
  await page.locator(".composer-input").fill("Responda apenas com a palavra: oi");
  await page.locator(".send-btn.ready").click();
  await page.waitForSelector(".status-pill.status-running", { timeout: 20000 });
  await page.waitForSelector(".status-pill.status-idle", { timeout: 90000 });
  await page.waitForFunction(() => document.querySelectorAll(".msg-assistant .md").length > 0, null, { timeout: 15000 });
  await sleep(300);
  await shot("13-managed-reply.png");
  const replyText = (await page.locator(".msg-assistant .md").last().innerText()).toLowerCase();
  check("managed session replies with the real model", replyText.includes("oi"), JSON.stringify(replyText));

  // 4. Real extension dialogs answered from the phone UI.
  await page.locator(".composer-input").fill("/asktest");
  await page.locator(".send-btn.ready").click();
  await page.waitForSelector(".dialog-sheet", { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector(".dialog-title")?.textContent === "Permitir deploy?", null, { timeout: 15000 });
  await sleep(350);
  await shot("14-dialog-real.png");
  check("real extension confirm dialog appears", (await page.locator(".dialog-title").innerText()) === "Permitir deploy?");
  await page.locator(".dialog-buttons .primary-btn").click(); // Confirmar

  await page.waitForFunction(() => document.querySelector(".dialog-title")?.textContent === "Ambiente", null, { timeout: 15000 });
  await sleep(250);
  check("select dialog lists the options", (await page.locator(".dialog-option").allInnerTexts()).includes("staging"));
  await page.locator(".dialog-option", { hasText: "staging" }).click();

  await page.waitForFunction(() => document.querySelector(".dialog-title")?.textContent === "Observação", null, { timeout: 15000 });
  await sleep(250);
  await page.locator(".dialog-input").fill("pelo navegador");
  await page.locator(".dialog-buttons .primary-btn").click(); // Enviar

  await page.waitForSelector(".toast", { timeout: 15000 });
  await page.waitForFunction(
    () => Array.from(document.querySelectorAll(".toast")).some((el) => (el.textContent || "").includes("confirm=true select=staging input=pelo navegador")),
    null,
    { timeout: 15000 },
  );
  await sleep(300);
  await shot("15-dialog-toast.png");
  check("the real extension receives all answers from the UI", true);
  check("dialog closed after answering", (await page.locator(".dialog-sheet").count()) === 0);

  // 5. Close the managed session from the drawer.
  await page.locator('button[aria-label="Abrir sessões"]').click();
  await page.waitForSelector(".drawer");
  await page.locator(".drawer .ghost-btn.danger").click();
  await page.waitForSelector(".sessions-page", { timeout: 15000 });
  await sleep(350);
  check("managed session closes from the drawer", (await page.locator(".sessions-page").count()) === 1);
  check("no browser console errors", consoleErrors.length === 0, consoleErrors.join(" | "));
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await cleanup();
  await sleep(300);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
