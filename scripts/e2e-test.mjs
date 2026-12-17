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
const askExtensionPath = path.join(ROOT, ".tmp", "e2e-ask-extension.ts");
fs.writeFileSync(
  askExtensionPath,
  `import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerCommand("asktest", {
    description: "Triggers confirm, select and input dialogs for the bridge test",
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
const pi = spawn("pi", ["--mode", "rpc", "--no-session", "-e", extensionPath], {
  cwd: WORKSPACE,
  env: {
    ...process.env,
    PI_MOBILE_STATE_DIR: STATE_DIR,
    PI_MOBILE_PORT: String(PORT),
    PI_MOBILE_EXTRA_EXTENSION: askExtensionPath,
  },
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

  // 9. Create a hub-managed session from the phone protocol (pi --mode rpc owned by the hub).
  const ws3 = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${recovered.pairCode}`);
  ws = ws3;
  const managed = {
    sessionId: null,
    sessions: [],
    events: [],
    dialogs: [],
    toasts: [],
    results: new Map(),
    detail: null,
    state: null,
    removed: false,
  };
  ws3.onmessage = (ev) => {
    if (typeof ev.data !== "string") return;
    const msg = JSON.parse(ev.data);
    if (msg.type === "hello" || msg.type === "sessions") managed.sessions = msg.sessions || [];
    if (["create_result", "cmd_result", "dialog_result"].includes(msg.type)) managed.results.set(msg.id, msg);
    if (msg.type === "session" && msg.session.id === managed.sessionId) managed.detail = msg.session;
    if (msg.type === "session_state" && msg.sessionId === managed.sessionId) managed.state = msg.state;
    if (msg.type === "session_removed" && msg.sessionId === managed.sessionId) managed.removed = true;
    if (msg.type === "event" && msg.sessionId === managed.sessionId) {
      managed.events.push(msg.event);
      if (msg.event.type === "ui_dialog") managed.dialogs.push(msg.event.dialog);
      if (msg.event.type === "hub_notify") managed.toasts.push(msg.event);
    }
  };
  await new Promise((resolve, reject) => {
    ws3.onopen = resolve;
    ws3.onerror = () => reject(new Error("ws3 failed"));
  });
  const sendApp = (payload) => ws3.send(JSON.stringify(payload));
  const waitFor = async (predicate, timeoutMs, label) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (predicate()) return true;
      await sleep(100);
    }
    throw new Error(`timeout waiting for ${label}`);
  };

  sendApp({ type: "create_session", id: "create-1", cwd: WORKSPACE, name: "from-phone" });
  await waitFor(() => managed.results.has("create-1"), 40000, "create_result");
  const createResult = managed.results.get("create-1");
  check("create_session starts a managed pi session", createResult.ok === true && typeof createResult.sessionId === "string", JSON.stringify(createResult));
  managed.sessionId = createResult.sessionId;
  await waitFor(() => managed.sessions.some((s) => s.id === managed.sessionId && s.managed === true), 10000, "managed session listed");
  const managedSummary = managed.sessions.find((s) => s.id === managed.sessionId);
  check("managed session is listed with name, cwd and model", managedSummary.name === "from-phone" && managedSummary.cwd === WORKSPACE && Boolean(managedSummary.model?.id), JSON.stringify(managedSummary));
  sendApp({ type: "subscribe", sessionId: managed.sessionId });
  await waitFor(() => managed.detail && managed.detail.id === managed.sessionId, 10000, "managed detail");
  check("managed session snapshot starts empty", managed.detail.messages.length === 0);

  // 10. Prompt roundtrip on the managed session.
  sendApp({ type: "cmd", id: "mg-1", sessionId: managed.sessionId, command: { name: "prompt", text: "Responda apenas com a palavra: oi" } });
  await waitFor(() => managed.results.has("mg-1"), 30000, "managed prompt accepted");
  check("managed session accepts a prompt", managed.results.get("mg-1").ok === true, JSON.stringify(managed.results.get("mg-1")));
  await waitFor(() => managed.events.some((e) => e.type === "agent_settled"), 90000, "managed agent_settled");
  const managedText = managed.events
    .filter((e) => e.type === "message_update")
    .map((e) => (e.assistantMessageEvent?.type === "text_delta" ? e.assistantMessageEvent.delta : ""))
    .join("");
  check("managed session streams the real model reply", managedText.toLowerCase().includes("oi"), JSON.stringify(managedText));
  check(
    "managed session forwards user and assistant message events",
    managed.events.some((e) => e.type === "message_end" && e.message?.role === "user") &&
      managed.events.some((e) => e.type === "message_end" && e.message?.role === "assistant"),
  );
  managed.detail = null;
  sendApp({ type: "subscribe", sessionId: managed.sessionId });
  await waitFor(() => managed.detail && managed.detail.id === managed.sessionId, 10000, "managed resubscribe");
  const managedRoles = managed.detail.messages.map((m) => m.role);
  check("managed transcript snapshot survives in the hub", managedRoles.includes("user") && managedRoles.includes("assistant") && managed.detail.status === "idle", JSON.stringify({ roles: managedRoles, status: managed.detail.status }));

  // 11. Dialogs answered from the phone (confirm → select → input) through a real extension.
  sendApp({ type: "cmd", id: "mg-2", sessionId: managed.sessionId, command: { name: "prompt", text: "/asktest" } });
  await waitFor(() => managed.dialogs.length >= 1, 30000, "confirm dialog");
  const confirmDialog = managed.dialogs[0];
  check("confirm dialog reaches the app", confirmDialog.kind === "confirm" && confirmDialog.title === "Permitir deploy?" && confirmDialog.message === "Publicar em produção agora?", JSON.stringify(confirmDialog));
  await waitFor(() => managed.state?.uiPrompt?.requestId === confirmDialog.requestId, 5000, "dialog in session state");
  sendApp({ type: "dialog_response", sessionId: managed.sessionId, requestId: confirmDialog.requestId, response: { confirmed: true } });
  await waitFor(() => managed.dialogs.length >= 2, 20000, "select dialog");
  const selectDialog = managed.dialogs[1];
  check("select dialog carries its options", selectDialog.kind === "select" && selectDialog.options?.includes("staging") && selectDialog.options?.includes("production"), JSON.stringify(selectDialog));
  sendApp({ type: "dialog_response", sessionId: managed.sessionId, requestId: selectDialog.requestId, response: { value: "staging" } });
  await waitFor(() => managed.dialogs.length >= 3, 20000, "input dialog");
  const inputDialog = managed.dialogs[2];
  check("input dialog carries its placeholder", inputDialog.kind === "input" && inputDialog.placeholder === "opcional", JSON.stringify(inputDialog));
  sendApp({ type: "dialog_response", sessionId: managed.sessionId, requestId: inputDialog.requestId, response: { value: "testado pelo celular" } });
  await waitFor(
    () => managed.toasts.some((t) => String(t.message).includes("confirm=true select=staging input=testado pelo celular")),
    20000,
    "dialog result notify",
  );
  check("the extension receives the answers given on the phone", true);
  await waitFor(() => managed.state && managed.state.uiPrompt == null, 5000, "dialog cleared");
  check("dialog clears from session state after answering", true);

  // 12. Close the managed session from the phone.
  sendApp({ type: "close_session", id: "close-1", sessionId: managed.sessionId });
  await waitFor(() => managed.results.has("close-1"), 10000, "close_session ack");
  check("close_session is acknowledged", managed.results.get("close-1").ok === true);
  await waitFor(() => managed.removed === true, 10000, "managed session removed");
  check("closed managed session disappears from the app", true);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  cleanup();
  await sleep(300);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
