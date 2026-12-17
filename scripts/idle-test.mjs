#!/usr/bin/env node
/**
 * Idle process lifecycle test:
 *   hub-managed pi processes stop after PI_MOBILE_IDLE_TIMEOUT_MS of inactivity,
 *   stay listed as sleeping, resume transparently on subscribe/command, and
 *   shut down cleanly when ended.
 *
 *   node scripts/idle-test.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.IDLE_TEST_PORT || 8792);
const STATE_DIR = path.join(ROOT, ".tmp", "idle-test-state");
const SESSIONS_DIR = path.join(ROOT, ".tmp", "idle-test-sessions");
const WORKSPACE = path.join(ROOT, ".tmp", "idle-test-workspace");
const IDLE_MS = Number(process.env.IDLE_TEST_MS || 1100);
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
fs.mkdirSync(WORKSPACE, { recursive: true });
fs.mkdirSync(SESSIONS_DIR, { recursive: true });

const encodedWorkspace = "--" + WORKSPACE.replace(/^[\\/]/, "").replace(/[\\/:]/g, "-") + "--";
const savedDir = path.join(SESSIONS_DIR, encodedWorkspace);
fs.mkdirSync(savedDir, { recursive: true });
const savedPath = path.join(savedDir, "2026-12-17T01-00-00-000Z_saved-idle-1.jsonl");
fs.writeFileSync(
  savedPath,
  [
    JSON.stringify({ type: "session", version: 3, id: "saved-idle-1", timestamp: "2026-12-17T01:00:00.000Z", cwd: WORKSPACE }),
    JSON.stringify({ type: "message", id: "m1", parentId: null, timestamp: "2026-12-17T01:00:02.000Z", message: { role: "user", content: "Idle question", timestamp: Date.now() - 900000 } }),
    JSON.stringify({ type: "message", id: "m2", parentId: "m1", timestamp: "2026-12-17T01:00:05.000Z", message: { role: "assistant", content: [{ type: "text", text: "Idle answer" }], stopReason: "stop", provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 10, output: 5, totalTokens: 15 }, timestamp: Date.now() - 800000 } }),
    JSON.stringify({ type: "session_info", id: "m3", parentId: "m2", timestamp: "2026-12-17T01:00:06.000Z", name: "idle saved" }),
  ].join("\n") + "\n",
);

const piBin =
  process.env.PI_MOBILE_PI_BIN ||
  (fs.existsSync(path.join(os.homedir(), ".pi", "agent", "bin", "pi"))
    ? path.join(os.homedir(), ".pi", "agent", "bin", "pi")
    : "pi");
const hub = spawn(process.execPath, [path.join(ROOT, "hub", "hub.mjs")], {
  env: {
    ...process.env,
    PI_MOBILE_STATE_DIR: STATE_DIR,
    PI_MOBILE_PORT: String(PORT),
    PI_MOBILE_IDLE_TIMEOUT_MS: String(IDLE_MS),
    PI_CODING_AGENT_SESSION_DIR: SESSIONS_DIR,
    PI_MOBILE_PI_BIN: piBin,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let hubStderr = "";
hub.stderr.on("data", (chunk) => {
  hubStderr += chunk.toString();
});

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}${detail && !ok ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`check failed: ${name}${detail ? ` — ${detail}` : ""}`);
}

let ws = null;
function cleanup() {
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  try {
    hub.kill("SIGTERM");
  } catch {
    /* ignore */
  }
}
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

try {
  let state = null;
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    try {
      const res = await fetch(`${BASE}/health`);
      const data = await res.json();
      if (data.service === "pi-mobile-hub") {
        state = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
        break;
      }
    } catch {
      /* retry */
    }
  }
  check("test hub is up with idle timeout configured", Boolean(state), hubStderr.slice(-400));

  ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${state.pairCode}`);
  const app = { sessions: [], detail: null, results: new Map(), removed: false };
  ws.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    const msg = JSON.parse(event.data);
    if (msg.type === "sessions") app.sessions = msg.sessions || [];
    if (msg.type === "session") app.detail = msg.session;
    if (["create_result", "cmd_result"].includes(msg.type)) app.results.set(msg.id, msg);
    if (msg.type === "sessions_list") app.sessionsList = msg.sessions || [];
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
  const summary = () => app.sessions.find((session) => session.id === "saved-idle-1");
  const waitAsleep = async () => {
    await waitFor(() => summary()?.sleeping === true, IDLE_MS + 8000, "session sleeping");
  };
  const waitAwake = async (expectedPid) => {
    await waitFor(() => {
      const current = summary();
      return current && current.sleeping === false && current.pid && current.pid !== expectedPid;
    }, 15000, "session awake");
    return summary().pid;
  };

  // 1. Resume a saved session; the managed pi process starts.
  send({ type: "resume_session", id: "idle-resume", sessionPath: savedPath });
  await waitFor(() => app.results.has("idle-resume"), 40000, "resume_session");
  const resumed = app.results.get("idle-resume");
  check("saved session resumes as a hub-managed session", resumed.ok === true && resumed.sessionId === "saved-idle-1", JSON.stringify(resumed));
  await waitFor(() => summary()?.pid, 10000, "managed pid");
  const firstPid = summary().pid;
  check("resumed session has a live pi process", alive(firstPid) && summary().managed === true && summary().sleeping === false, JSON.stringify(summary()));
  send({ type: "subscribe", sessionId: "saved-idle-1" });
  await waitFor(() => app.detail && app.detail.id === "saved-idle-1", 10000, "session detail");
  check("resumed session loads its transcript", app.detail.messages.some((m) => JSON.stringify(m).includes("Idle answer")));

  // 2. After inactivity the pi process is killed and the session stays listed as sleeping.
  await waitAsleep();
  const sleeping = summary();
  check(
    "idle managed session is marked sleeping and keeps its live entry",
    sleeping.sleeping === true && sleeping.managed === true && sleeping.pid === undefined && app.removed === false,
    JSON.stringify(sleeping),
  );
  let firstGone = false;
  for (let i = 0; i < 60; i++) {
    if (!alive(firstPid)) {
      firstGone = true;
      break;
    }
    await sleep(100);
  }
  check("idle pi process is actually terminated", firstGone, `pid ${firstPid} still alive`);

  // 3. The sleeping session still appears as live in the saved-session list.
  send({ type: "list_sessions", id: "idle-list", cwd: WORKSPACE });
  await waitFor(() => Array.isArray(app.sessionsList), 8000, "sessions_list");
  const listed = app.sessionsList.find((item) => item.id === "saved-idle-1");
  check(
    "sleeping session remains available for resume in the saved list",
    Boolean(listed && listed.live === true && listed.liveSessionId === "saved-idle-1"),
    JSON.stringify(listed),
  );

  // 4. Sending a command to a sleeping session wakes it automatically.
  send({ type: "cmd", id: "idle-name", sessionId: "saved-idle-1", command: { name: "set_name", sessionName: "awake-again" } });
  await waitFor(() => app.results.has("idle-name"), 25000, "rename result");
  check("command on a sleeping session is accepted after auto-resume", app.results.get("idle-name").ok === true, JSON.stringify(app.results.get("idle-name")));
  const secondPid = await waitAwake(firstPid);
  check(
    "auto-resume starts a fresh pi process with the same session id and applies the command",
    secondPid !== firstPid && alive(secondPid) && summary().id === "saved-idle-1" && summary().name === "awake-again",
    JSON.stringify({ secondPid, summary: summary() }),
  );

  // 5. Second idle period sleeps again; subscribing (reopening the session) wakes it.
  await waitAsleep();
  let secondGone = false;
  for (let i = 0; i < 60; i++) {
    if (!alive(secondPid)) {
      secondGone = true;
      break;
    }
    await sleep(100);
  }
  check("second idle period terminates the resumed pi process", secondGone, `pid ${secondPid} still alive`);
  send({ type: "unsubscribe" });
  send({ type: "subscribe", sessionId: "saved-idle-1" });
  const thirdPid = await waitAwake(secondPid);
  check("opening a sleeping session resumes it automatically", thirdPid !== secondPid && alive(thirdPid), `pid ${thirdPid}`);

  // 6. Ending the session removes it and stops the process.
  send({ type: "close_session", id: "idle-close", sessionId: "saved-idle-1" });
  await waitFor(() => app.results.has("idle-close"), 10000, "close_session");
  await waitFor(() => app.removed === true, 10000, "session_removed");
  let thirdGone = false;
  for (let i = 0; i < 60; i++) {
    if (!alive(thirdPid)) {
      thirdGone = true;
      break;
    }
    await sleep(100);
  }
  check("ending a session removes it and terminates the pi process", app.results.get("idle-close").ok === true && thirdGone);

  // 7. A brand-new empty session with no persisted transcript is dropped after the idle timeout.
  send({ type: "create_session", id: "idle-empty", cwd: WORKSPACE, name: "empty-idle" });
  await waitFor(() => app.results.has("idle-empty"), 40000, "empty create_session");
  const emptyCreated = app.results.get("idle-empty");
  check("new empty session starts on the hub", emptyCreated.ok === true && typeof emptyCreated.sessionId === "string", JSON.stringify(emptyCreated));
  const emptyId = emptyCreated.sessionId;
  await waitFor(() => app.sessions.find((session) => session.id === emptyId)?.pid, 10000, "empty session pid");
  const emptyPid = app.sessions.find((session) => session.id === emptyId).pid;
  await waitFor(() => !app.sessions.some((session) => session.id === emptyId), IDLE_MS + 8000, "empty session dropped");
  let emptyGone = false;
  for (let i = 0; i < 60; i++) {
    if (!alive(emptyPid)) {
      emptyGone = true;
      break;
    }
    await sleep(100);
  }
  check("empty session without a saved transcript is dropped and its process stopped", emptyGone, `pid ${emptyPid} still alive`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  cleanup();
  await sleep(400);
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed.`);
