#!/usr/bin/env node
/**
 * Real end-to-end test: runs the actual pi extension inside `pi --mode rpc`,
 * lets it start the hub, connects as the phone app over the hub WebSocket,
 * sends a prompt, and verifies the real model response streams back.
 *
 *   node scripts/e2e-test.mjs
 *
 * Uses the current pi installation and configured model (one tiny prompt).
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.E2E_PORT || 8798);
const STATE_DIR = path.join(ROOT, ".tmp", "e2e-state");
const WORKSPACE = path.join(ROOT, ".tmp", "e2e-workspace");
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
  if (!ok) {
    cleanup();
    process.exitCode = 1;
    throw new Error(`check failed: ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// Stop a hub left over from an earlier run on our test port.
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

// ---------------------------------------------------------------------------
// Start the real pi with the extension in RPC mode
// ---------------------------------------------------------------------------

const extensionPath = path.join(ROOT, "extension", "index.ts");
const pi = spawn("pi", ["--mode", "rpc", "--no-session", "-e", extensionPath], {
  cwd: WORKSPACE,
  env: { ...process.env, PI_MOBILE_STATE_DIR: STATE_DIR, PI_MOBILE_PORT: String(PORT) },
  stdio: ["pipe", "pipe", "pipe"],
});
let piStderr = "";
let piExited = null;
pi.stderr.on("data", (chunk) => {
  piStderr += chunk.toString();
});
pi.stdout.on("data", () => {
  /* drain the RPC stream so pi never blocks on a full pipe */
});
pi.on("exit", (code, signal) => {
  piExited = { code, signal };
});

let hubPid = null;
let ws = null;
function cleanup() {
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  try {
    if (!piExited) pi.kill("SIGTERM");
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
  // 1. The extension spawns the hub and writes its state file.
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
  check("extension auto-starts the hub", Boolean(state), piStderr.slice(-500));
  check("hub state file has port, token and pair code", state.port === PORT && state.token.length === 32 && /^[A-F0-9]{6}$/.test(state.pairCode));

  // 2. Static app is served by the hub.
  const indexRes = await fetch(`${BASE}/`);
  const indexHtml = await indexRes.text();
  check("hub serves the built web app", indexRes.status === 200 && indexHtml.includes("Pi Mobile"));
  const manifestRes = await fetch(`${BASE}/manifest.webmanifest`);
  check("PWA manifest is served", manifestRes.status === 200 && (await manifestRes.json()).short_name === "Pi");

  // 3. Unauthorized app connections are rejected.
  const rejected = await new Promise((resolve) => {
    const bad = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=000000`);
    let gotMessage = false;
    bad.onmessage = () => {
      gotMessage = true;
    };
    bad.onopen = () => resolve(false);
    bad.onclose = () => resolve(!gotMessage);
    bad.onerror = () => {};
    setTimeout(() => resolve(!gotMessage), 1500);
  });
  check("wrong pairing code is rejected", rejected);

  // 4. The phone app sees the live pi session.
  ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${state.pairCode}`);
  const events = [];
  let session = null;
  let detail = null;
  let sessionId = null;
  let cmdResult = null;
  let assistantText = "";
  let settled = false;
  let settledEvent = null;

  const subscribed = new Promise((resolve) => {
    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      const msg = JSON.parse(ev.data);
      if (msg.type === "hello" && msg.sessions.length && !sessionId) {
        session = msg.sessions[0];
        sessionId = session.id;
        ws.send(JSON.stringify({ type: "subscribe", sessionId }));
      }
      if (msg.type === "sessions" && msg.sessions.length && !sessionId) {
        session = msg.sessions[0];
        sessionId = session.id;
        ws.send(JSON.stringify({ type: "subscribe", sessionId }));
      }
      if (msg.type === "session" && msg.session.id === sessionId) {
        detail = msg.session;
        resolve();
      }
      if (msg.type === "cmd_result") cmdResult = msg;
      if (msg.type === "event" && msg.sessionId === sessionId) {
        const event = msg.event;
        events.push(event);
        if (event.type === "message_update") {
          const ame = event.assistantMessageEvent;
          if (ame?.type === "text_delta") assistantText += ame.delta || "";
        }
        if (event.type === "agent_settled") {
          settled = true;
          settledEvent = event;
        }
      }
    };
  });
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("app websocket failed to open"));
  });

  for (let i = 0; i < 60 && !sessionId; i++) await sleep(150);
  check("live pi session attaches to the hub", Boolean(sessionId), piStderr.slice(-500));
  check("session summary has cwd, model and idle status", session.cwd === WORKSPACE && Boolean(session.model?.id) && session.status === "idle", JSON.stringify(session));
  await Promise.race([subscribed, sleep(4000)]);
  check("session detail snapshot is delivered on subscribe", detail && Array.isArray(detail.messages) && detail.messages.length === 0);

  // 5. Prompt roundtrip through the real model.
  ws.send(
    JSON.stringify({
      type: "cmd",
      id: "e2e-prompt-1",
      sessionId,
      command: { name: "prompt", text: "Responda apenas com a palavra: ok" },
    }),
  );
  for (let i = 0; i < 240 && !(cmdResult && settled); i++) await sleep(250);
  check("prompt command is accepted", cmdResult?.ok === true, JSON.stringify(cmdResult));
  check("assistant text streams back from the real model", assistantText.toLowerCase().includes("ok"), `text=${JSON.stringify(assistantText)} events=${events.map((e) => e.type).join(",")} stderr=${piStderr.slice(-300)}`);
  check("agent settles after the run", settled && settledEvent?.aborted === false);
  check("user and assistant message events were forwarded", events.some((e) => e.type === "message_end" && e.message?.role === "user") && events.some((e) => e.type === "message_end" && e.message?.role === "assistant"));

  // 6. Re-subscribing returns the full transcript kept by the hub.
  detail = null;
  ws.send(JSON.stringify({ type: "subscribe", sessionId }));
  for (let i = 0; i < 20 && !detail; i++) await sleep(100);
  const roles = (detail?.messages || []).map((m) => m.role);
  check("hub keeps a transcript snapshot for late joiners", roles.includes("user") && roles.includes("assistant"), JSON.stringify(roles));
  check("session status returns to idle", detail?.status === "idle" && detail?.messageCount >= 2, JSON.stringify({ status: detail?.status, count: detail?.messageCount }));
  check("preview is plain text (markdown stripped)", typeof detail?.preview === "string" && !detail.preview.includes("**"));

  // 7. The pi process is still healthy after the bridge roundtrip.
  check("pi kept running through the bridge", piExited === null);

  // 8. Hub recovery: if the hub dies, the extension respawns it and re-attaches the session.
  const oldPid = hubPid;
  ws.close();
  process.kill(oldPid, "SIGTERM");
  await sleep(400);
  let recovered = null;
  for (let i = 0; i < 120; i++) {
    await sleep(200);
    try {
      const res = await fetch(`${BASE}/health`);
      const data = await res.json();
      if (data.service === "pi-mobile-hub" && data.pid !== oldPid) {
        recovered = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
        hubPid = recovered.pid;
        break;
      }
    } catch {
      /* hub is down, extension will respawn it */
    }
  }
  check("extension respawns the hub after it dies", Boolean(recovered) && recovered.token === state.token, piStderr.slice(-300));

  const ws2 = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${recovered.pairCode}`);
  ws = ws2;
  const recoveredDetail = await new Promise((resolve) => {
    let subscribed = false;
    ws2.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      const msg = JSON.parse(ev.data);
      if (msg.type === "hello" || msg.type === "sessions") {
        const found = (msg.sessions || []).some((s) => s.id === sessionId);
        if (found && !subscribed) {
          subscribed = true;
          ws2.send(JSON.stringify({ type: "subscribe", sessionId }));
        }
      }
      if (msg.type === "session" && msg.session.id === sessionId) resolve(msg.session);
    };
    setTimeout(() => resolve(null), 8000);
  });
  const recoveredRoles = (recoveredDetail?.messages || []).map((m) => m.role);
  check("session re-attaches with its transcript after hub restart", recoveredRoles.includes("user") && recoveredRoles.includes("assistant"), JSON.stringify(recoveredRoles));
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  cleanup();
  await sleep(300);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
