#!/usr/bin/env node
/**
 * Pi Mobile standalone server control.
 *
 *   pi-mobile start [--port N]   start the hub without opening pi
 *   pi-mobile stop               stop the hub (stays stopped until start or /mobile)
 *   pi-mobile restart            stop then start
 *   pi-mobile status             show address, port, pairing code and sessions
 *   pi-mobile pair               print the pairing URL, code and terminal QR
 *
 * The hub serves the PWA, accepts phone connections and starts hub-managed
 * pi sessions on demand. It is not tied to a TUI pi session.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import qrcode from "qrcode-generator";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const HUB_PATH = process.env.PI_MOBILE_HUB_PATH || path.join(ROOT, "hub", "hub.mjs");
const STATE_DIR = process.env.PI_MOBILE_STATE_DIR || path.join(os.homedir(), ".pi", "agent", "mobile-bridge");
const STATE_FILE = path.join(STATE_DIR, "state.json");
const STOP_FILE = path.join(STATE_DIR, "stopped");
const LOG_FILE = path.join(STATE_DIR, "hub.log");
const DEFAULT_PORT = Number(process.env.PI_MOBILE_PORT || 8787);
const ANDROID_APP_URL =
  process.env.PI_MOBILE_APP_URL || "https://github.com/offclocklabs/pi-mobile-app/releases/latest";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function usage() {
  console.log(`Pi Mobile server

Usage:
  pi-mobile start [--port <port>]   Start the hub without opening pi
  pi-mobile stop                    Stop the hub and keep it stopped
  pi-mobile restart [--port <port>] Restart the hub
  pi-mobile status                  Show server status and pairing info
  pi-mobile pair                    Print URLs, pairing code and QR code

Environment:
  PI_MOBILE_PORT                Hub port (default 8787)
  PI_MOBILE_HOST                Bind address (default 0.0.0.0)
  PI_MOBILE_STATE_DIR           State/token directory
  PI_MOBILE_IDLE_TIMEOUT_MS     Stop idle managed pi processes after this time
                                (default 300000 = 5 min, 0 disables)`);
}

function parsePort(args) {
  const idx = args.indexOf("--port");
  if (idx >= 0) {
    const value = Number(args[idx + 1]);
    if (!Number.isFinite(value) || value < 1 || value > 65535) {
      console.error("Invalid port:", args[idx + 1]);
      process.exit(2);
    }
    return Math.floor(value);
  }
  return DEFAULT_PORT;
}

function readState(dir = STATE_DIR) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8"));
    if (typeof raw?.port === "number" && typeof raw?.token === "string") return raw;
  } catch {
    /* missing or invalid */
  }
  return null;
}

function lanUrls(port) {
  const interfaces = os.networkInterfaces();
  const virtualName = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|cilium|lxc|cni|flannel|podman)/i;
  const primary = [];
  const other = [];
  for (const [name, list] of Object.entries(interfaces)) {
    if (virtualName.test(name)) continue;
    for (const addr of list || []) {
      if (addr.family !== "IPv4" || addr.internal || addr.address.startsWith("169.254.")) continue;
      const url = `http://${addr.address}:${port}`;
      if (/^(en|eth|wl|wlan|tailscale)/i.test(name)) primary.push(url);
      else other.push(url);
    }
  }
  return [...new Set([...primary, ...other])];
}

async function health(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1200) });
    const data = await res.json();
    if (data?.service === "pi-mobile-hub") return data;
  } catch {
    /* not running */
  }
  return null;
}

async function findHub(preferredPort) {
  const state = readState();
  const candidates = [];
  if (state?.port) candidates.push(state.port);
  if (preferredPort) candidates.push(preferredPort);
  for (const port of [...new Set(candidates)]) {
    const info = await health(port);
    if (info) return { port, info, state: state?.port === port ? state : null };
  }
  const fallback = readState();
  return fallback ? { port: fallback.port, info: null, state: fallback } : null;
}

function renderTerminalQr(text) {
  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const margin = 2;
    const total = count + margin * 2;
    const isLight = (row, col) => {
      if (row < margin || col < margin || row >= total - margin || col >= total - margin) return true;
      return !qr.isDark(row - margin, col - margin);
    };
    const lines = [];
    for (let row = 0; row < total; row += 2) {
      let line = "";
      for (let col = 0; col < total; col++) {
        const top = isLight(row, col);
        const bottom = row + 1 < total && isLight(row + 1, col);
        line += top && bottom ? "█" : top ? "▀" : bottom ? "▄" : " ";
      }
      lines.push(line);
    }
    return lines.join("\n");
  } catch {
    return "";
  }
}

function pairInfo(port, stateOverride, healthInfo) {
  const state = stateOverride || readState();
  const token = state?.token || "";
  const code = state?.pairCode || (token ? token.slice(0, 6).toUpperCase() : "");
  const tokenFile = path.join(STATE_DIR, "token");
  let resolvedToken = token;
  if (!resolvedToken) {
    try {
      resolvedToken = fs.readFileSync(tokenFile, "utf8").trim();
    } catch {
      /* ignore */
    }
  }
  const resolvedCode = code || resolvedToken.slice(0, 6).toUpperCase();
  const urls = Array.isArray(state?.lanUrls) && state.lanUrls.length ? state.lanUrls : lanUrls(port);
  return {
    port,
    version: healthInfo?.version || state?.version || "unknown",
    pid: healthInfo?.pid || state?.pid,
    sessions: healthInfo?.sessions ?? 0,
    token: resolvedToken,
    code: resolvedCode,
    urls,
    lanUrls: urls,
  };
}

function printPairing(info, { qr = true } = {}) {
  const pairUrls = info.urls.length
    ? info.urls.slice(0, 3).map((url) => `${url}/#pair=${info.code}`)
    : [`http://127.0.0.1:${info.port}/#pair=${info.code}`];
  const lines = [
    "📱 Pi Mobile — scan the QR or open the URL on your phone (same Wi-Fi):",
    ...(qr ? [renderTerminalQr(pairUrls[0]), ""] : []),
    ...pairUrls,
    "",
    `Pairing code: ${info.code}`,
    `Android app (optional): ${ANDROID_APP_URL}`,
  ];
  console.log(lines.filter((line, index, list) => !(line === "" && list[index - 1] === "")).join("\n"));
}

function printStatus(info) {
  console.log(`Pi Mobile hub v${info.version} running on port ${info.port} (pid ${info.pid || "?"})`);
  console.log(`Sessions: ${info.sessions}`);
  const urls = info.urls.length ? info.urls : [`http://127.0.0.1:${info.port}`];
  console.log("Open on your phone:", urls.slice(0, 3).join("  "));
  console.log(`Pairing code: ${info.code}`);
  console.log(`State: ${STATE_DIR}`);
}

function markStopped() {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(STOP_FILE, `${new Date().toISOString()}\n`);
}

function clearStopped() {
  try {
    fs.rmSync(STOP_FILE, { force: true });
  } catch {
    /* ignore */
  }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function start(args) {
  const port = parsePort(args);
  const running = await findHub(port);
  if (running?.info) {
    clearStopped();
    console.log("Pi Mobile hub is already running.");
    printStatus(pairInfo(running.port, running.state || readState(running.port), running.info));
    return 0;
  }
  clearStopped();
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  let child;
  try {
    child = spawn(process.execPath, [HUB_PATH], {
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        PI_MOBILE_PORT: String(port),
        PI_MOBILE_STATE_DIR: STATE_DIR,
      },
    });
    child.unref();
  } catch (err) {
    markStopped();
    console.error(`Could not start the hub: ${err.message}`);
    return 1;
  }
  let info = null;
  for (let i = 0; i < 80; i++) {
    await sleep(100);
    const h = await health(port);
    if (h) {
      const state = readState();
      info = pairInfo(port, state, h);
      break;
    }
  }
  if (!info) {
    console.error(`The hub did not respond on port ${port}. Check ${LOG_FILE}.`);
    return 1;
  }
  printStatus(info);
  console.log("");
  printPairing(info);
  console.log("\nServer runs standalone — no pi session required. Create sessions from the app or open pi and run /mobile.");
  return 0;
}

async function stop(args) {
  const port = parsePort(args);
  markStopped();
  const hub = await findHub(port);
  const pid = hub?.info?.pid || (hub?.info ? null : hub?.state?.pid);
  if (!hub || (!hub.info && !pidAlive(pid))) {
    console.log("Pi Mobile hub is already stopped.");
    return 0;
  }
  const targetPid = hub.info?.pid || hub.state?.pid;
  if (!pidAlive(targetPid)) {
    console.log("Pi Mobile hub is already stopped.");
    return 0;
  }
  try {
    process.kill(targetPid, "SIGTERM");
  } catch (err) {
    console.error(`Could not stop the hub (pid ${targetPid}): ${err.message}`);
    return 1;
  }
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    if (!pidAlive(targetPid) && !(await health(port))) break;
  }
  if (pidAlive(targetPid)) {
    try {
      process.kill(targetPid, "SIGKILL");
    } catch {
      /* ignore */
    }
    await sleep(150);
  }
  console.log(`Pi Mobile hub stopped (pid ${targetPid}).`);
  console.log("It stays stopped until `pi-mobile start` or /mobile inside pi.");
  return 0;
}

async function status(args) {
  const port = parsePort(args);
  const hub = await findHub(port);
  if (hub?.info) {
    printStatus(pairInfo(hub.port, hub.state || readState(hub.port), hub.info));
    return 0;
  }
  console.log("Pi Mobile hub is stopped.");
  console.log(`Run \`pi-mobile start\` to start it on port ${port}.`);
  return 1;
}

async function pair(args) {
  const port = parsePort(args);
  const hub = await findHub(port);
  if (!hub?.info) {
    console.error("Pi Mobile hub is not running. Start it with `pi-mobile start`.");
    return 1;
  }
  printPairing(pairInfo(hub.port, hub.state || readState(hub.port), hub.info));
  return 0;
}

const [command, ...rest] = process.argv.slice(2);
try {
  let code = 0;
  switch (command) {
    case "start":
      code = await start(rest);
      break;
    case "stop":
      code = await stop(rest);
      break;
    case "restart": {
      const stopCode = await stop(rest);
      code = stopCode === 0 ? await start(rest) : stopCode;
      break;
    }
    case "status":
      code = await status(rest);
      break;
    case "pair":
      code = await pair(rest);
      break;
    case "-h":
    case "--help":
    case "help":
    case undefined:
      usage();
      break;
    default:
      console.error(`Unknown command: ${command}`);
      usage();
      code = 2;
  }
  process.exit(code);
} catch (err) {
  console.error(`pi-mobile: ${(err && err.message) || String(err)}`);
  process.exit(1);
}
