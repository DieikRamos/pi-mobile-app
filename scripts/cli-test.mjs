#!/usr/bin/env node
/**
 * Standalone server CLI test:
 *   pi-mobile start / status / stop works without opening pi, serves the PWA,
 *   accepts a phone connection and creates a hub-managed session.
 *
 *   node scripts/cli-test.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.CLI_TEST_PORT || 8790);
const STATE_DIR = path.join(ROOT, ".tmp", "cli-test-state");
const SESSIONS_DIR = path.join(ROOT, ".tmp", "cli-test-sessions");
const WORKSPACE = path.join(ROOT, ".tmp", "cli-test-workspace");
const BIN = path.join(ROOT, "bin", "pi-mobile.mjs");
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
fs.rmSync(SESSIONS_DIR, { recursive: true, force: true });
fs.rmSync(WORKSPACE, { recursive: true, force: true });
fs.mkdirSync(SESSIONS_DIR, { recursive: true });
fs.mkdirSync(WORKSPACE, { recursive: true });
fs.writeFileSync(path.join(WORKSPACE, "README.md"), "# standalone\n");

const env = {
  ...process.env,
  // A hub-managed pi process sets PI_MOBILE_MANAGED=1; clear it so the
  // extension under test attaches normally when tests run from inside the app.
  PI_MOBILE_MANAGED: "",
  PI_MOBILE_STATE_DIR: STATE_DIR,
  PI_MOBILE_PORT: String(PORT),
  PI_CODING_AGENT_SESSION_DIR: SESSIONS_DIR,
  PI_MOBILE_PI_BIN:
    process.env.PI_MOBILE_PI_BIN ||
    (fs.existsSync(path.join(os.homedir(), ".pi", "agent", "bin", "pi"))
      ? path.join(os.homedir(), ".pi", "agent", "bin", "pi")
      : "pi"),
};
const cli = (args, timeout = 20000) =>
  spawnSync(process.execPath, [BIN, ...args], { env, encoding: "utf8", timeout });

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`check failed: ${name}${detail ? ` — ${detail}` : ""}`);
}

let hubPid = null;
let ws = null;
let pi = null;
function cleanup() {
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  try {
    pi?.kill("SIGTERM");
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
  // 1. Start the hub from the CLI with no pi TUI session open.
  const start = cli(["start", "--port", String(PORT)]);
  const startOut = `${start.stdout || ""}\n${start.stderr || ""}`;
  check("pi-mobile start exits successfully", start.status === 0, startOut.slice(-500));
  check(
    "start prints the standalone URL, pairing code and QR code",
    startOut.includes(`port ${PORT}`) &&
      startOut.includes("Pairing code:") &&
      startOut.includes("#pair=") &&
      startOut.includes("█"),
    startOut.slice(0, 500),
  );
  const state = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
  hubPid = state.pid;
  const healthRes = await fetch(`${BASE}/health`);
  const health = await healthRes.json();
  check(
    "hub is serving the PWA without any pi session attached",
    healthRes.status === 200 &&
      health.service === "pi-mobile-hub" &&
      health.port === PORT &&
      health.sessions === 0 &&
      (await (await fetch(`${BASE}/`)).text()).includes("Pi Mobile"),
    JSON.stringify(health),
  );
  check("start clears the stopped marker", !fs.existsSync(path.join(STATE_DIR, "stopped")));

  // 2. A phone app connects with the pairing code and creates a managed session.
  ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${state.pairCode}`);
  const app = { hello: null, sessions: [], results: new Map(), detail: null, removed: false };
  ws.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    const msg = JSON.parse(event.data);
    if (msg.type === "hello") app.hello = msg;
    if (msg.type === "sessions") app.sessions = msg.sessions || [];
    if (["create_result", "cmd_result"].includes(msg.type)) app.results.set(msg.id, msg);
    if (msg.type === "session") app.detail = msg.session;
    if (msg.type === "session_removed") app.removed = true;
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("app websocket failed"));
  });
  const send = (payload) => ws.send(JSON.stringify(payload));
  const waitFor = async (predicate, timeout, label) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (predicate()) return;
      await sleep(100);
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  await waitFor(() => app.hello !== null, 5000, "hello");
  check(
    "app pairs with the standalone hub using the printed code",
    typeof app.hello.version === "string" && Array.isArray(app.hello.sessions),
    JSON.stringify(app.hello),
  );

  send({ type: "create_session", id: "cli-create", cwd: WORKSPACE, name: "cli-session" });
  await waitFor(() => app.results.has("cli-create"), 40000, "create_session");
  const created = app.results.get("cli-create");
  check("app creates a hub-managed session on the standalone server", created.ok === true && typeof created.sessionId === "string", JSON.stringify(created));
  await waitFor(() => app.sessions.some((s) => s.id === created.sessionId && s.managed === true), 10000, "managed summary");
  send({ type: "subscribe", sessionId: created.sessionId });
  await waitFor(() => app.detail && app.detail.id === created.sessionId, 10000, "session detail");
  check("managed session opens with the standalone hub transcript", app.detail.id === created.sessionId && Array.isArray(app.detail.messages));
  send({ type: "close_session", id: "cli-close", sessionId: created.sessionId });
  await waitFor(() => app.results.has("cli-close"), 10000, "close_session");
  await waitFor(() => app.removed === true, 10000, "session_removed");

  // 3. Status and idempotent start.
  const status = cli(["status", "--port", String(PORT)]);
  check(
    "pi-mobile status reports the running standalone hub",
    status.status === 0 && (status.stdout || "").includes(`port ${PORT}`) && (status.stdout || "").includes(state.pairCode),
    `${status.status} ${status.stdout} ${status.stderr}`,
  );
  const again = cli(["start", "--port", String(PORT)]);
  check(
    "pi-mobile start is idempotent when the hub is already running",
    again.status === 0 && (again.stdout || "").includes("already running"),
    `${again.status} ${again.stdout} ${again.stderr}`,
  );

  // 4. Stop, verify it stays down, status fails, and a restart works.
  const stop = cli(["stop", "--port", String(PORT)]);
  check("pi-mobile stop exits successfully", stop.status === 0 && (stop.stdout || "").includes("stopped"), `${stop.status} ${stop.stdout} ${stop.stderr}`);
  await sleep(400);
  let down = false;
  try {
    await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(500) });
  } catch {
    down = true;
  }
  check("hub is down after pi-mobile stop", down);
  check("stop leaves a stopped marker so pi will not respawn it", fs.existsSync(path.join(STATE_DIR, "stopped")));
  const stoppedStatus = cli(["status", "--port", String(PORT)]);
  check(
    "pi-mobile status reports stopped with a non-zero exit code",
    stoppedStatus.status === 1 && (stoppedStatus.stdout || "").includes("stopped"),
    `${stoppedStatus.status} ${stoppedStatus.stdout}`,
  );
  const restart = cli(["start", "--port", String(PORT)]);
  const restartedHealth = restart.status === 0 ? await (await fetch(`${BASE}/health`)).json() : null;
  if (restartedHealth?.pid) hubPid = restartedHealth.pid;
  check("pi-mobile start works again after stop", Boolean(restartedHealth?.ok), `${restart.status} ${restart.stdout} ${restart.stderr}`);

  // 5. A running pi extension respects the stopped marker and reconnects after CLI start.
  const watchState = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
  const watch = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${watchState.pairCode}`);
  const watched = { sessions: [] };
  watch.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    const msg = JSON.parse(event.data);
    if (msg.type === "hello" || msg.type === "sessions") watched.sessions = msg.sessions || [];
  };
  await new Promise((resolve, reject) => {
    watch.onopen = resolve;
    watch.onerror = () => reject(new Error("watch websocket failed"));
  });
  pi = spawn(env.PI_MOBILE_PI_BIN, ["--mode", "rpc", "--no-session", "-e", path.join(ROOT, "extension", "index.ts")], {
    cwd: WORKSPACE,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const notifies = [];
  let piOutBuf = "";
  pi.stdout.on("data", (chunk) => {
    piOutBuf += chunk.toString();
    let idx;
    while ((idx = piOutBuf.indexOf("\n")) >= 0) {
      const line = piOutBuf.slice(0, idx);
      piOutBuf = piOutBuf.slice(idx + 1);
      if (!line.trim()) continue;
      let record;
      try {
        record = JSON.parse(line);
      } catch {
        continue;
      }
      if (record.type === "extension_ui_request" && record.method === "notify") {
        notifies.push(String(record.message || ""));
      }
    }
  });
  pi.stderr.on("data", () => {});
  let attached = false;
  for (let i = 0; i < 300; i++) {
    if (watched.sessions.some((item) => item.managed !== true)) {
      attached = true;
      break;
    }
    await sleep(100);
  }
  check("running pi extension attaches to the CLI-started hub", attached, JSON.stringify(watched.sessions));
  watch.close();
  const slash = (action) => pi.stdin.write(JSON.stringify({ type: "prompt", message: `/mobile-server ${action}` }) + "\n");
  const waitNotify = async (predicate, timeoutMs, label) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const found = notifies.find(predicate);
      if (found) return found;
      await sleep(100);
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  notifies.length = 0;
  slash("status");
  const slashStatus = await waitNotify((msg) => msg.includes("running on port") && msg.includes(`port ${PORT}`), 10000, "slash status");
  check("slash /mobile-server status reports the running detached hub", slashStatus.includes("Sessions attached:"), slashStatus);
  const stopWithPi = cli(["stop", "--port", String(PORT)]);
  check("stop with a pi extension running exits successfully", stopWithPi.status === 0, `${stopWithPi.status} ${stopWithPi.stdout} ${stopWithPi.stderr}`);
  await sleep(3000);
  let stayedDown = false;
  try {
    await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(500) });
  } catch {
    stayedDown = true;
  }
  check("extension does not respawn the hub after pi-mobile stop", stayedDown);
  const startAgain = cli(["start", "--port", String(PORT)]);
  check("start after stop with pi open succeeds", startAgain.status === 0, `${startAgain.status} ${startAgain.stdout} ${startAgain.stderr}`);
  const newState = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
  hubPid = newState.pid;
  const ws2 = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${newState.pairCode}`);
  const app2 = { sessions: [] };
  ws2.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    const msg = JSON.parse(event.data);
    if (msg.type === "hello" || msg.type === "sessions") app2.sessions = msg.sessions || [];
  };
  await new Promise((resolve, reject) => {
    ws2.onopen = resolve;
    ws2.onerror = () => reject(new Error("second app websocket failed"));
  });
  let reattached = false;
  for (let i = 0; i < 120; i++) {
    if (app2.sessions.some((item) => item.managed !== true)) {
      reattached = true;
      break;
    }
    await sleep(100);
  }
  ws2.close();
  check("pi extension reconnects and re-attaches after pi-mobile start", reattached, JSON.stringify(app2.sessions));

  // 6. Slash commands inside pi control the detached server.
  notifies.length = 0;
  slash("stop");
  const slashStop = await waitNotify((msg) => msg.includes("Pi Mobile server stopped"), 15000, "slash stop");
  await sleep(300);
  let slashDown = false;
  try {
    await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(500) });
  } catch {
    slashDown = true;
  }
  check(
    "slash /mobile-server stop stops the hub and keeps it stopped",
    slashDown && fs.existsSync(path.join(STATE_DIR, "stopped")),
    `${slashStop} down=${slashDown}`,
  );
  notifies.length = 0;
  slash("start");
  const slashStart = await waitNotify((msg) => msg.includes("Pi Mobile server started detached"), 15000, "slash start");
  const startHealth = await fetch(`${BASE}/health`).then((res) => res.json()).catch(() => null);
  if (startHealth?.pid) hubPid = startHealth.pid;
  check(
    "slash /mobile-server start starts the hub detached and prints pairing info",
    Boolean(startHealth?.ok) && slashStart.includes(`Detached hub on port ${PORT}`) && slashStart.includes("#pair=") && slashStart.includes("Pairing code:"),
    slashStart.slice(0, 400),
  );
  const finalStop = cli(["stop", "--port", String(PORT)]);
  check("final stop succeeds", finalStop.status === 0);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  cleanup();
  await sleep(250);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
