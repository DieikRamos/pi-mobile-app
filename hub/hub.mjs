#!/usr/bin/env node
/**
 * Pi Mobile — hub.
 *
 * A zero-dependency LAN server that:
 *   - serves the installable web app (web/dist),
 *   - accepts WebSocket connections from pi extensions (each live pi session attaches here),
 *   - accepts WebSocket connections from the phone app, multiplexes sessions and
 *     relays live events/commands between them.
 *
 * It is started automatically by the pi extension, but can also be run directly:
 *   node hub/hub.mjs
 */

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WEB_DIST = path.join(ROOT, "web", "dist");
const VERSION = "0.11.3";
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME = 32 * 1024 * 1024;
const APK_URL =
  process.env.PI_MOBILE_APK_URL ||
  "https://github.com/offclocklabs/pi-mobile-app/releases/latest/download/Pi-Mobile-debug.apk";

const STATE_DIR = process.env.PI_MOBILE_STATE_DIR || path.join(os.homedir(), ".pi", "agent", "mobile-bridge");
const TOKEN_FILE = path.join(STATE_DIR, "token");
const STATE_FILE = path.join(STATE_DIR, "state.json");
const PREFS_FILE = path.join(STATE_DIR, "prefs.json");
const STOP_FILE = path.join(STATE_DIR, "stopped");
const LOG_FILE = path.join(STATE_DIR, "hub.log");
const SESSIONS_ROOT =
  process.env.PI_CODING_AGENT_SESSION_DIR || path.join(os.homedir(), ".pi", "agent", "sessions");
const PORT = Number(process.env.PI_MOBILE_PORT || 8787);
const HOST = process.env.PI_MOBILE_HOST || "0.0.0.0";
// Hub-owned pi processes are stopped after this much inactivity and resume
// on demand when the session is opened again (0 disables the timer).
const IDLE_TIMEOUT_MS = (() => {
  const raw = process.env.PI_MOBILE_IDLE_TIMEOUT_MS;
  if (raw === undefined || raw === "") return 5 * 60 * 1000;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 5 * 60 * 1000;
})();

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function ensureStateDir() {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
}

function loadOrCreateToken() {
  ensureStateDir();
  try {
    const existing = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (/^[a-f0-9]{32}$/.test(existing)) return existing;
  } catch {
    /* create below */
  }
  const token = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(TOKEN_FILE, token + "\n", { mode: 0o600 });
  return token;
}

const TOKEN = loadOrCreateToken();
const PAIR_CODE = TOKEN.slice(0, 6).toUpperCase();

function cleanPrefList(value, max = 200) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key) => typeof key === "string" && key.trim()).map((key) => key.trim()))].slice(
    -max,
  );
}

function cleanFolders(value) {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set();
  const seenNames = new Set();
  const out = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name =
      typeof item.name === "string" ? item.name.trim().replace(/\s+/g, " ") : "";
    if (!id || id.length > 64 || !name || name.length > 60) continue;
    const nameKey = name.toLowerCase();
    if (seenIds.has(id) || seenNames.has(nameKey)) continue;
    seenIds.add(id);
    seenNames.add(nameKey);
    out.push({ id, name });
    if (out.length >= 50) break;
  }
  return out;
}

function cleanSessionFolders(value, folders) {
  const out = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  const validIds = new Set(folders.map((folder) => folder.id));
  let count = 0;
  for (const [rawKey, rawFolderId] of Object.entries(value)) {
    if (count >= 500) break;
    const key = rawKey.trim();
    if (!key || key.length > 300) continue;
    if (typeof rawFolderId !== "string" || !validIds.has(rawFolderId)) continue;
    out[key] = rawFolderId;
    count += 1;
  }
  return out;
}

function loadPrefs() {
  try {
    const raw = JSON.parse(fs.readFileSync(PREFS_FILE, "utf8"));
    const folders = cleanFolders(raw?.folders);
    return {
      pinned: cleanPrefList(raw?.pinned),
      archived: cleanPrefList(raw?.archived),
      hiddenProjects: cleanPrefList(raw?.hiddenProjects),
      folders,
      sessionFolders: cleanSessionFolders(raw?.sessionFolders, folders),
    };
  } catch {
    return { pinned: [], archived: [], hiddenProjects: [], folders: [], sessionFolders: {} };
  }
}

function savePrefs() {
  ensureStateDir();
  try {
    const tmp = PREFS_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(prefs, null, 2) + "\n", { mode: 0o600 });
    fs.renameSync(tmp, PREFS_FILE);
  } catch {
    /* best-effort persistence */
  }
}

let prefs = loadPrefs();

function tokenMatches(value) {
  if (typeof value !== "string" || !value) return false;
  const candidate = value.trim().toLowerCase();
  return candidate === TOKEN || candidate.toUpperCase() === PAIR_CODE;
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

/** @type {Map<string, SessionRecord>} */
const sessions = new Map();
/** @type {Set<AppConn>} */
const apps = new Set();
/** @type {Map<string, {app: AppConn, timer: NodeJS.Timeout}>} */
const pendingCommands = new Map();
/** @type {Set<ManagedSession>} */
const managedChildren = new Set();
const notifications = [];
let notificationSeq = 0;
const NOTIFICATION_EPOCH = crypto.randomUUID();
const MAX_NOTIFICATIONS = 200;

/**
 * @typedef {{
 *   id: string, name?: string, cwd: string,
 *   model?: {provider?: string, id?: string, name?: string},
 *   thinkingLevel?: string, busy: boolean, uiPrompt?: {kind: string, title?: string}|null,
 *   startedAt: number, updatedAt: number, hostname?: string, pid?: number,
 *   sessionFile?: string
 * }} SessionInfo
 * @typedef {{
 *   info: SessionInfo, messages: any[], ext: WSConn|null, subscribers: Set<AppConn>,
 *   removeTimer?: NodeJS.Timeout|null
 * }} SessionRecord
 */

function statusOf(rec) {
  if (rec.info.uiPrompt) return "waiting";
  if (rec.info.busy) return "running";
  return "idle";
}

function textOfContent(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (!block || typeof block !== "object") return "";
      if (block.type === "text") return block.text || "";
      if (block.type === "image") return "[image]";
      return "";
    })
    .join("\n");
}

function cleanPreview(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function computePreview(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || typeof m !== "object") continue;
    if (m.role === "system") continue;
    let text = "";
    if (m.role === "user") text = textOfContent(m.content);
    else if (m.role === "assistant") {
      if (Array.isArray(m.content)) {
        for (let b = m.content.length - 1; b >= 0; b--) {
          const block = m.content[b];
          if (block?.type === "text" && block.text && block.text.trim()) {
            text = block.text;
            break;
          }
        }
      }
    } else if (m.role === "custom" || m.role === "compactionSummary" || m.role === "branchSummary") {
      text = typeof m.content === "string" ? m.content : m.summary || "";
    }
    text = cleanPreview(text);
    if (text) return text.slice(0, 140);
  }
  return "";
}

function summaryOf(rec) {
  const info = rec.info;
  return {
    id: info.id,
    name: info.name || undefined,
    cwd: info.cwd || "",
    model: info.model || null,
    thinkingLevel: info.thinkingLevel || undefined,
    status: statusOf(rec),
    uiPrompt: info.uiPrompt || null,
    startedAt: info.startedAt,
    updatedAt: info.updatedAt,
    hostname: info.hostname,
    pid: rec.sleeping ? undefined : info.pid,
    managed: Boolean(rec.managed || rec.sleeping),
    sleeping: Boolean(rec.sleeping),
    messageCount: rec.messages.filter((m) => m && m.role !== "system").length,
    preview: computePreview(rec.messages),
  };
}

function detailOf(rec) {
  return { ...summaryOf(rec), messages: rec.messages };
}

function sendJson(conn, payload) {
  try {
    conn.sendText(JSON.stringify(payload));
  } catch {
    /* connection closing */
  }
}

function broadcastSessions() {
  if (apps.size === 0) return;
  const list = [...sessions.values()].map(summaryOf).sort((a, b) => b.updatedAt - a.updatedAt);
  const payload = JSON.stringify({ type: "sessions", sessions: list });
  for (const app of apps) app.sendText(payload);
}

function broadcastPrefs() {
  const payload = JSON.stringify({ type: "prefs_updated", prefs });
  for (const app of apps) {
    try {
      app.sendText(payload);
    } catch {
      /* ignore */
    }
  }
}

function sendToSubscribers(sessionId, payload) {
  const rec = sessions.get(sessionId);
  if (!rec) return;
  const text = JSON.stringify(payload);
  for (const app of rec.subscribers) {
    try {
      app.sendText(text);
    } catch {
      /* ignore */
    }
  }
}

function sendSessionDetail(app, rec) {
  sendJson(app, { type: "session", session: detailOf(rec) });
}

function sendDetailToSubscriber(app, rec) {
  if (app.sessionId === rec.info.id) sendJson(app, { type: "session", session: detailOf(rec) });
  else if (app.watched?.has(rec.info.id)) sendJson(app, { type: "watched_session", session: detailOf(rec) });
}

function messageKey(m) {
  if (m?.role === "toolResult" && m?.toolCallId) return `toolResult:${m.toolCallId}`;
  return `${m?.role}:${m?.timestamp}`;
}

function upsertMessage(messages, message) {
  if (!message || typeof message !== "object") return;
  const key = messageKey(message);
  const idx = messages.findIndex((m) => m && messageKey(m) === key);
  if (idx >= 0) messages[idx] = message;
  else messages.push(message);
}

// ---------------------------------------------------------------------------
// Minimal WebSocket implementation (RFC 6455, text frames)
// ---------------------------------------------------------------------------

function encodeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || "", "utf8");
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, data]);
}

class WSConn {
  constructor(socket, pathName) {
    this.socket = socket;
    this.pathName = pathName;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentOpcode = 0;
    this.closed = false;
    /** @type {(text: string) => void} */
    this.onText = () => {};
    /** @type {() => void} */
    this.onClose = () => {};
    this.alive = true;

    socket.on("data", (chunk) => this._onData(chunk));
    socket.on("close", () => this._finish());
    socket.on("error", () => this._finish());
    socket.setNoDelay(true);
    socket.setTimeout(0);

    this.pingTimer = setInterval(() => {
      if (this.closed) return;
      if (!this.alive) {
        this.destroy();
        return;
      }
      this.alive = false;
      try {
        this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
      } catch {
        this.destroy();
      }
    }, 25000);
    this.pingTimer.unref?.();
  }

  sendText(text) {
    if (this.closed) return;
    this.socket.write(encodeFrame(0x1, text));
  }

  sendJson(payload) {
    this.sendText(JSON.stringify(payload));
  }

  close(code = 1000, reason = "") {
    if (this.closed) return;
    const payload = Buffer.alloc(2 + Buffer.byteLength(reason));
    payload.writeUInt16BE(code, 0);
    payload.write(reason, 2);
    try {
      this.socket.write(encodeFrame(0x8, payload));
      this.socket.end();
    } catch {
      /* ignore */
    }
    this._finish();
  }

  destroy() {
    try {
      this.socket.destroy();
    } catch {
      /* ignore */
    }
    this._finish();
  }

  _finish() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.pingTimer);
    this.onClose();
  }

  _onData(chunk) {
    this.alive = true;
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    try {
      this._parse();
    } catch {
      this.destroy();
    }
  }

  _parse() {
    while (!this.closed) {
      const buf = this.buffer;
      if (buf.length < 2) return;
      const b0 = buf[0];
      const b1 = buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_FRAME)) throw new Error("frame too large");
        len = Number(big);
        offset = 10;
      }
      if (len > MAX_FRAME) throw new Error("frame too large");
      let maskKey = null;
      if (masked) {
        if (buf.length < offset + 4) return;
        maskKey = buf.subarray(offset, offset + 4);
        offset += 4;
      }
      if (buf.length < offset + len) return;
      let payload = Buffer.from(buf.subarray(offset, offset + len));
      this.buffer = buf.subarray(offset + len);
      if (maskKey) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3];
      }

      if (opcode === 0x8) {
        // close
        this.close();
        return;
      }
      if (opcode === 0x9) {
        // ping → pong
        try {
          this.socket.write(encodeFrame(0xa, payload));
        } catch {
          this.destroy();
        }
        continue;
      }
      if (opcode === 0xa) continue; // pong
      if (opcode === 0x0) {
        // continuation
        this.fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragments);
          this.fragments = [];
          this._deliver(this.fragmentOpcode, full);
        }
        continue;
      }
      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this._deliver(opcode, payload);
        } else {
          this.fragmentOpcode = opcode;
          this.fragments = [payload];
        }
      }
    }
  }

  _deliver(opcode, payload) {
    if (opcode !== 0x1) return;
    this.onText(payload.toString("utf8"));
  }
}

// ---------------------------------------------------------------------------
// Hub protocol
// ---------------------------------------------------------------------------

class ExtConn {
  constructor(ws) {
    this.ws = ws;
    /** @type {string|null} */
    this.sessionId = null;
    this.attached = false;
  }
}

class AppConn {
  constructor(ws) {
    this.ws = ws;
    /** @type {string|null} */
    this.sessionId = null;
    /** @type {Set<SessionRecord>} */
    this.subscriptions = new Set();
    /** @type {Map<string, SessionRecord>} */
    this.watched = new Map();
  }
  sendText(text) {
    this.ws.sendText(text);
  }
}

function handleExtMessage(conn, msg) {
  switch (msg.type) {
    case "attach": {
      const info = msg.session;
      if (!info || typeof info.id !== "string") return;
      const prev = sessions.get(info.id);
      if (prev?.removeTimer) {
        clearTimeout(prev.removeTimer);
        prev.removeTimer = null;
      }
      // If the extension re-attached under a different session id, drop the old one.
      if (conn.sessionId && conn.sessionId !== info.id) detachExtSession(conn, conn.sessionId);
      conn.sessionId = info.id;
      conn.attached = true;

      const rec = {
        info: {
          id: info.id,
          name: info.name || undefined,
          cwd: info.cwd || "",
          model: info.model || null,
          thinkingLevel: info.thinkingLevel,
          busy: Boolean(info.busy),
          uiPrompt: info.uiPrompt || null,
          startedAt: info.startedAt || Date.now(),
          updatedAt: Date.now(),
          hostname: info.hostname,
          pid: info.pid,
          sessionFile: info.sessionFile,
        },
        messages: Array.isArray(msg.messages) ? msg.messages.filter((m) => m && m.role !== "system") : [],
        ext: conn,
        managed: null,
        sleeping: false,
        subscribers: prev?.subscribers || new Set(),
        removeTimer: null,
        runActive: Boolean(info.busy),
      };
      sessions.set(info.id, rec);
      for (const sub of [...rec.subscribers]) {
        if (!apps.has(sub)) rec.subscribers.delete(sub);
      }
      broadcastSessions();
      for (const app of rec.subscribers) sendDetailToSubscriber(app, rec);
      break;
    }
    case "event": {
      if (!conn.sessionId) return;
      const rec = sessions.get(conn.sessionId);
      if (!rec || rec.ext !== conn) return;
      const event = msg.event;
      if (!event || typeof event !== "object") return;
      dispatchEvent(rec, event);
      break;
    }
    case "state": {
      if (!conn.sessionId) return;
      const rec = sessions.get(conn.sessionId);
      if (!rec || rec.ext !== conn) return;
      const state = msg.state || {};
      if (typeof state.name === "string" || state.name === null) rec.info.name = state.name || undefined;
      if (state.model) rec.info.model = state.model;
      if (state.thinkingLevel) rec.info.thinkingLevel = state.thinkingLevel;
      if (typeof state.busy === "boolean") {
        rec.info.busy = state.busy;
        if (state.busy) rec.runActive = true;
      }
      rec.info.updatedAt = Date.now();
      broadcastSessions();
      sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
      break;
    }
    case "cmd_result": {
      const pending = pendingCommands.get(msg.id);
      if (!pending) return;
      pendingCommands.delete(msg.id);
      clearTimeout(pending.timer);
      let data = msg.data;
      if (pending.command?.name === "list_commands" && msg.ok) {
        data = { ...(data || {}), commands: mergeBuiltinCommands(data?.commands) };
      }
      sendJson(pending.app, { type: "cmd_result", id: msg.id, ok: Boolean(msg.ok), error: msg.error, data });
      break;
    }
    case "ping":
      conn.ws.sendJson({ type: "pong" });
      break;
  }
}

function applyExtensionEvent(rec, event) {
  const info = rec.info;
  info.updatedAt = Date.now();
  const type = event.type;
  switch (type) {
    case "message_start":
    case "message_end": {
      const message = event.message;
      if (message && message.role !== "system") upsertMessage(rec.messages, message);
      break;
    }
    case "agent_start":
      info.busy = true;
      rec.runActive = true;
      break;
    case "session_compact": {
      rec.messages.push({
        role: "compactionSummary",
        content: "Contexto compactado",
        summary: "Contexto compactado",
        customType: event.reason || "compaction",
        timestamp: Date.now(),
      });
      break;
    }
    case "agent_settled":
      info.busy = false;
      rec.runActive = false;
      break;
    case "ui_prompt_start":
      info.uiPrompt = { kind: event.kind || "custom", title: event.title };
      break;
    case "ui_prompt_end":
      info.uiPrompt = null;
      break;
    case "session_info_changed":
      info.name = event.name || undefined;
      break;
    case "model_select":
      if (event.model) info.model = event.model;
      break;
    case "thinking_level_select":
      if (event.level) info.thinkingLevel = event.level;
      break;
  }
  if (
    [
      "message_start",
      "message_end",
      "agent_start",
      "agent_settled",
      "ui_prompt_start",
      "ui_prompt_end",
      "session_info_changed",
      "model_select",
      "thinking_level_select",
      "session_compact",
    ].includes(type)
  ) {
    broadcastSessions();
  }
  if (type === "ui_prompt_start" || type === "ui_prompt_end") {
    sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
  }
}

function detachExtSession(conn, sessionId) {
  const rec = sessions.get(sessionId);
  if (!rec || rec.ext !== conn) return;
  rec.ext = null;
  rec.info.updatedAt = Date.now();
  if (rec.removeTimer) clearTimeout(rec.removeTimer);
  rec.removeTimer = setTimeout(() => {
    const current = sessions.get(sessionId);
    if (current && !current.ext) {
      sessions.delete(sessionId);
      broadcastSessions();
      for (const app of apps) {
        app.subscriptions.delete(current);
        const wasWatched = app.watched.has(sessionId);
        app.watched.delete(sessionId);
        current.subscribers.delete(app);
        if (app.sessionId === sessionId || wasWatched) {
          sendJson(app, { type: "session_removed", sessionId });
        }
      }
    }
  }, 2500);
  rec.removeTimer.unref?.();
  sendToSubscribers(sessionId, { type: "session_state", sessionId, state: { ...summaryOf(rec), offline: true } });
}

// ---------------------------------------------------------------------------
// Hub-managed sessions (pi --mode rpc)
//
// Sessions started from the phone run as RPC-mode pi processes owned by the
// hub. The hub speaks the RPC JSONL protocol directly, which also gives the
// app full dialog support (confirm / select / input / editor).
// ---------------------------------------------------------------------------

function resolvePiBin() {
  if (process.env.PI_MOBILE_PI_BIN) return process.env.PI_MOBILE_PI_BIN;
  const wrapper = path.join(os.homedir(), ".pi", "agent", "bin", "pi");
  if (fs.existsSync(wrapper)) return wrapper;
  const root = process.env.PI_MANAGED_INSTALL_ROOT || path.join(os.homedir(), ".pi", "agent", "install");
  try {
    const version = fs.readFileSync(path.join(root, "current-version"), "utf8").trim();
    const bin = path.join(root, "releases", version, "node_modules", ".bin", "pi");
    if (fs.existsSync(bin)) return bin;
  } catch {
    /* fall back to PATH */
  }
  return "pi";
}

function compactToolText(result) {
  try {
    if (typeof result === "string") return result;
    if (result && Array.isArray(result.content)) {
      return result.content
        .map((block) => {
          if (!block || typeof block !== "object") return "";
          if (block.type === "text") return block.text || "";
          if (block.type === "image") return "[image]";
          return "";
        })
        .join("\n");
    }
    if (result && typeof result.output === "string") return result.output;
    if (result === undefined || result === null) return "";
    return JSON.stringify(result);
  } catch {
    return "";
  }
}

function truncateText(text, max = 60000) {
  if (text.length <= max) return text;
  return text.slice(0, max) + `\n… [${text.length - max} caracteres omitidos]`;
}

function terminateManagedChild(managed) {
  if (!managed || !managed.alive) return;
  if (managed.killTimer) clearTimeout(managed.killTimer);
  try {
    managed.child.kill("SIGTERM");
  } catch {
    /* ignore */
  }
  const timer = setTimeout(() => {
    if (!managed.alive) return;
    try {
      managed.child.kill("SIGKILL");
    } catch {
      /* ignore */
    }
  }, 3000);
  timer.unref?.();
  managed.killTimer = timer;
}

function spawnManagedPi(cwd, name, sessionPath) {
  const args = ["--mode", "rpc"];
  if (sessionPath) args.push("--session", sessionPath);
  else if (name) args.push("--name", name);
  const extra = process.env.PI_MOBILE_EXTRA_EXTENSION;
  if (extra) {
    for (const ext of extra.split(path.delimiter).filter(Boolean)) args.push("-e", ext);
  }
  const child = spawn(resolvePiBin(), args, {
    cwd,
    env: { ...process.env, PI_MOBILE_MANAGED: "1" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const managed = {
    child,
    cwd,
    pending: new Map(),
    nextId: 1,
    stdoutBuf: "",
    stderrTail: "",
    pendingDialogs: new Map(),
    dialogTimers: new Map(),
    rec: null,
    alive: true,
    stopReason: null,
    exitPromise: null,
    resolveExit: null,
    killTimer: null,
  };
  managed.exitPromise = new Promise((resolve) => {
    managed.resolveExit = resolve;
  });
  managedChildren.add(managed);
  managed.write = (payload) => {
    if (!managed.alive || !child.stdin.writable) return false;
    try {
      child.stdin.write(JSON.stringify(payload) + "\n");
      return true;
    } catch {
      return false;
    }
  };

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    managed.stdoutBuf += chunk;
    let idx;
    while ((idx = managed.stdoutBuf.indexOf("\n")) >= 0) {
      let line = managed.stdoutBuf.slice(0, idx);
      managed.stdoutBuf = managed.stdoutBuf.slice(idx + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (!line.trim()) continue;
      let record;
      try {
        record = JSON.parse(line);
      } catch {
        continue;
      }
      try {
        handleManagedRecord(managed, record);
      } catch (err) {
        console.error("[hub] managed record error", err);
      }
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    managed.stderrTail = (managed.stderrTail + chunk).slice(-4000);
  });
  child.stdin.on("error", () => {});
  child.on("error", (err) => {
    const error = new Error(`could not start pi: ${err.message}`);
    for (const pending of managed.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    managed.pending.clear();
    managed.alive = false;
    managedChildren.delete(managed);
    managed.resolveExit?.();
  });
  child.on("exit", (code, signal) => handleManagedExit(managed, code, signal));
  return managed;
}

function managedRpc(managed, command, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    if (!managed.alive) {
      reject(new Error("o processo do pi encerrou"));
      return;
    }
    const id = `hub_${managed.nextId++}`;
    const timer = setTimeout(() => {
      managed.pending.delete(id);
      reject(new Error("timed out waiting for pi"));
    }, timeoutMs);
    timer.unref?.();
    managed.pending.set(id, { resolve, reject, timer });
    const ok = managed.write({ id, ...command });
    if (!ok) {
      clearTimeout(timer);
      managed.pending.delete(id);
      reject(new Error("could not talk to pi"));
    }
  });
}

function normalizeRpcEvent(record) {
  const type = record.type;
  switch (type) {
    case "message_start":
    case "message_end":
      return { type, message: record.message };
    case "message_update": {
      const ame = record.assistantMessageEvent;
      if (!ame || !ame.type) return null;
      const out = { type: ame.type, contentIndex: ame.contentIndex };
      if (typeof ame.delta === "string") out.delta = ame.delta;
      if (typeof ame.content === "string") out.content = ame.content;
      if (ame.toolCall) out.toolCall = ame.toolCall;
      if (ame.type === "toolcall_start") {
        out.block = {
          type: "toolCall",
          id: ame.id ?? ame.toolCall?.id,
          name: ame.toolName ?? ame.toolCall?.name,
          arguments: ame.toolCall?.arguments ?? {},
        };
      }
      return { type: "message_update", assistantMessageEvent: out };
    }
    case "tool_execution_start":
      return { type, toolCallId: record.toolCallId, toolName: record.toolName, args: record.args };
    case "tool_execution_update":
      return {
        type,
        toolCallId: record.toolCallId,
        toolName: record.toolName,
        output: truncateText(compactToolText(record.partialResult)),
      };
    case "tool_execution_end":
      return {
        type,
        toolCallId: record.toolCallId,
        toolName: record.toolName,
        isError: Boolean(record.isError),
        durationMs: record.durationMs,
        output: truncateText(compactToolText(record.result)),
      };
    case "agent_start":
      return { type: "agent_start" };
    case "agent_settled":
      return { type: "agent_settled", aborted: Boolean(record.aborted) };
    case "agent_end":
      return { type: "agent_end", willRetry: Boolean(record.willRetry) };
    case "session_info_changed":
      return { type: "session_info_changed", name: record.name || undefined };
    case "thinking_level_changed":
      return { type: "thinking_level_select", level: record.level };
    case "compaction_end":
      if (record.aborted) return null;
      if (record.errorMessage) return { type: "session_compact_failed", reason: record.reason, errorMessage: record.errorMessage };
      if (record.result) return { type: "session_compact", reason: record.reason };
      return null;
    default:
      return null;
  }
}

function notificationPreview(rec) {
  for (let i = rec.messages.length - 1; i >= 0; i--) {
    const message = rec.messages[i];
    if (!message || message.role !== "assistant") continue;
    let text = "";
    if (Array.isArray(message.content)) {
      for (const block of message.content) {
        if (block?.type === "text" && block.text && block.text.trim()) text = cleanPreview(block.text);
      }
    } else if (typeof message.content === "string") {
      text = cleanPreview(message.content);
    }
    if (message.stopReason === "error") {
      return { error: true, preview: (text || cleanPreview(message.errorMessage || "")).slice(0, 140) };
    }
    if (text) return { error: false, preview: text.slice(0, 140) };
  }
  return { error: false, preview: "" };
}

function announceSessionFinished(rec) {
  const info = rec.info;
  const name = info.name || (info.cwd ? path.basename(info.cwd) : "") || "pi";
  const { error, preview } = notificationPreview(rec);
  const notification = {
    id: `n_${Date.now()}_${notificationSeq + 1}`,
    seq: ++notificationSeq,
    sessionId: info.id,
    sessionName: name,
    title: error ? `Session "${name}" finished with an error` : `Session "${name}" finished`,
    body: preview || (error ? "Pi ran into an error." : "Reply ready."),
    kind: error ? "error" : "finished",
    at: Date.now(),
  };
  notifications.push(notification);
  if (notifications.length > MAX_NOTIFICATIONS) notifications.splice(0, notifications.length - MAX_NOTIFICATIONS);
  for (const app of apps) sendJson(app, { type: "notification", notification });
}

function dispatchEvent(rec, event) {
  const shouldAnnounce = event.type === "agent_settled" && !event.aborted && Boolean(rec.runActive);
  applyExtensionEvent(rec, event);
  if (rec.managed) touchIdleTimer(rec);
  sendToSubscribers(rec.info.id, { type: "event", sessionId: rec.info.id, event });
  if (shouldAnnounce) announceSessionFinished(rec);
}

function handleManagedRecord(managed, record) {
  if (!record || typeof record !== "object") return;
  if (managed.stopReason === "idle") return;
  if (record.type === "response") {
    const pending = managed.pending.get(record.id);
    if (!pending) return;
    managed.pending.delete(record.id);
    clearTimeout(pending.timer);
    if (record.success) pending.resolve(record.data ?? {});
    else pending.reject(new Error(record.error || "command rejected by pi"));
    return;
  }
  if (record.type === "extension_ui_request") {
    if (managed.rec) handleManagedUiRequest(managed.rec, record);
    return;
  }
  if (record.type === "extension_error") {
    if (managed.rec) {
      dispatchEvent(managed.rec, {
        type: "hub_notify",
        notifyType: "error",
        message: `Extension: ${record.error || "error"}`,
      });
    }
    return;
  }
  if (!managed.rec) return;
  const event = normalizeRpcEvent(record);
  if (event) dispatchEvent(managed.rec, event);
}

function handleManagedUiRequest(rec, req) {
  const managed = rec.managed;
  if (!managed) return;
  if (["select", "confirm", "input", "editor"].includes(req.method)) {
    const dialog = {
      requestId: req.id,
      kind: req.method,
      title: req.title || "",
      message: typeof req.message === "string" ? req.message : undefined,
      options: Array.isArray(req.options) ? req.options : undefined,
      placeholder: req.placeholder,
      prefill: req.prefill,
      timeout: typeof req.timeout === "number" ? req.timeout : undefined,
    };
    managed.pendingDialogs.set(req.id, dialog);
    const timer = setTimeout(
      () => clearManagedDialog(rec, req.id),
      dialog.timeout ? dialog.timeout + 1000 : 10 * 60 * 1000,
    );
    timer.unref?.();
    managed.dialogTimers.set(req.id, timer);
    rec.info.uiPrompt = dialog;
    rec.info.updatedAt = Date.now();
    sendToSubscribers(rec.info.id, {
      type: "event",
      sessionId: rec.info.id,
      event: { type: "ui_dialog", dialog },
    });
    sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
    broadcastSessions();
  } else if (req.method === "notify") {
    dispatchEvent(rec, {
      type: "hub_notify",
      notifyType: req.notifyType || "info",
      message: req.message || "",
    });
  }
}

function clearManagedDialog(rec, requestId) {
  const managed = rec.managed;
  if (managed) {
    managed.pendingDialogs.delete(requestId);
    const timer = managed.dialogTimers.get(requestId);
    if (timer) {
      clearTimeout(timer);
      managed.dialogTimers.delete(requestId);
    }
  }
  if (rec.info.uiPrompt && rec.info.uiPrompt.requestId === requestId) rec.info.uiPrompt = null;
  rec.info.updatedAt = Date.now();
  if (rec.managed) touchIdleTimer(rec);
  sendToSubscribers(rec.info.id, {
    type: "event",
    sessionId: rec.info.id,
    event: { type: "ui_dialog_closed", requestId },
  });
  sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
  broadcastSessions();
}

function removeManagedSession(rec) {
  if (rec.idleTimer) {
    clearTimeout(rec.idleTimer);
    rec.idleTimer = null;
  }
  if (sessions.get(rec.info.id) === rec) sessions.delete(rec.info.id);
  broadcastSessions();
  for (const app of apps) {
    app.subscriptions.delete(rec);
    const wasWatched = app.watched.has(rec.info.id);
    app.watched.delete(rec.info.id);
    rec.subscribers.delete(app);
    if (app.sessionId === rec.info.id || wasWatched) {
      sendJson(app, { type: "session_removed", sessionId: rec.info.id, managed: true });
    }
  }
}

function touchIdleTimer(rec) {
  if (!IDLE_TIMEOUT_MS) return;
  if (rec.idleTimer) clearTimeout(rec.idleTimer);
  if (!rec.managed || rec.sleeping) {
    rec.idleTimer = null;
    return;
  }
  rec.idleTimer = setTimeout(() => {
    rec.idleTimer = null;
    const managed = rec.managed;
    if (!managed || !managed.alive || rec.sleeping) return;
    if (rec.info.busy || rec.runActive || rec.info.uiPrompt) return;
    if (managed.pending.size > 0 || managed.pendingDialogs.size > 0) {
      touchIdleTimer(rec);
      return;
    }
    sleepManagedSession(rec);
  }, IDLE_TIMEOUT_MS);
  rec.idleTimer.unref?.();
}

function sleepManagedSession(rec) {
  const managed = rec.managed;
  if (!managed || !managed.alive || rec.sleeping) return false;
  if (rec.info.busy || rec.runActive || rec.info.uiPrompt) return false;
  if (managed.pending.size > 0 || managed.pendingDialogs.size > 0) return false;
  managed.stopReason = "idle";
  rec.managed = null;
  rec.runActive = false;
  if (rec.idleTimer) {
    clearTimeout(rec.idleTimer);
    rec.idleTimer = null;
  }
  for (const timer of managed.dialogTimers.values()) clearTimeout(timer);
  managed.dialogTimers.clear();
  managed.pendingDialogs.clear();
  const persisted = Boolean(rec.info.sessionFile && fs.existsSync(rec.info.sessionFile));
  terminateManagedChild(managed);
  if (!persisted) {
    // A brand-new session with no messages has no session file to resume yet;
    // stop the process and drop the empty session from the live list.
    rec.sleeping = false;
    rec.info.busy = false;
    rec.info.uiPrompt = null;
    rec.info.pid = undefined;
    removeManagedSession(rec);
    return true;
  }
  rec.sleeping = true;
  rec.stopping = managed;
  rec.info.busy = false;
  rec.info.uiPrompt = null;
  rec.info.pid = undefined;
  rec.info.updatedAt = Date.now();
  broadcastSessions();
  sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
  return true;
}

async function wakeManagedSession(rec) {
  if (rec.managed && rec.managed.alive) return rec.managed;
  if (rec.waking) return rec.waking;
  if (!rec.sleeping) throw new Error("Session unavailable");
  const wake = (async () => {
    if (rec.stopping?.exitPromise) await rec.stopping.exitPromise;
    if (sessions.get(rec.info.id) !== rec) throw new Error("Session unavailable");
    if (!rec.sleeping) {
      if (rec.managed && rec.managed.alive) return rec.managed;
      throw new Error("Session unavailable");
    }
    if (!rec.info.sessionFile || !fs.existsSync(rec.info.sessionFile)) {
      throw new Error("Session file unavailable");
    }
    const managed = spawnManagedPi(rec.info.cwd, rec.info.name, rec.info.sessionFile);
    managed.rec = rec;
    try {
      let state;
      try {
        state = await managedRpc(managed, { type: "get_state" }, 30000);
        if (!state || typeof state.sessionId !== "string") throw new Error("pi did not return the session state");
        if (state.sessionId !== rec.info.id) throw new Error("resumed session changed its id");
      } catch (err) {
        managed.stopReason = "wake_failed";
        terminateManagedChild(managed);
        throw err;
      }
      let messages = rec.messages;
      try {
        const messagesData = await managedRpc(managed, { type: "get_messages" }, 30000);
        if (Array.isArray(messagesData.messages)) {
          messages = messagesData.messages.filter((m) => m && m.role !== "system");
        }
      } catch {
        /* keep cached transcript */
      }
      if (sessions.get(rec.info.id) !== rec || !rec.sleeping) {
        managed.stopReason = "wake_failed";
        terminateManagedChild(managed);
        throw new Error("Session unavailable");
      }
      const model = state.model
        ? { provider: state.model.provider, id: state.model.id, name: state.model.name || state.model.id }
        : rec.info.model || null;
      rec.messages = messages;
      rec.managed = managed;
      rec.sleeping = false;
      rec.stopping = null;
      rec.runActive = Boolean(state.isStreaming);
      rec.info = {
        ...rec.info,
        name: state.sessionName || rec.info.name,
        model,
        thinkingLevel: state.thinkingLevel || rec.info.thinkingLevel,
        busy: Boolean(state.isStreaming),
        uiPrompt: null,
        pid: managed.child.pid,
        hostname: os.hostname(),
        updatedAt: Date.now(),
        sessionFile: state.sessionFile || rec.info.sessionFile,
      };
      broadcastSessions();
      for (const app of rec.subscribers) sendDetailToSubscriber(app, rec);
      sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
      touchIdleTimer(rec);
      return managed;
    } catch (err) {
      if (managed.alive) {
        managed.stopReason = "wake_failed";
        terminateManagedChild(managed);
      }
      throw err;
    }
  })();
  rec.waking = wake;
  try {
    return await wake;
  } finally {
    if (rec.waking === wake) rec.waking = null;
  }
}

function handleManagedExit(managed, code, signal) {
  managed.alive = false;
  if (managed.killTimer) {
    clearTimeout(managed.killTimer);
    managed.killTimer = null;
  }
  managedChildren.delete(managed);
  const error = new Error(
    `o pi encerrou (${signal || code || "fim"})${managed.stderrTail ? `: ${managed.stderrTail.trim().slice(-300)}` : ""}`,
  );
  for (const pending of managed.pending.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  managed.pending.clear();
  for (const timer of managed.dialogTimers.values()) clearTimeout(timer);
  managed.dialogTimers.clear();
  managed.pendingDialogs.clear();
  if (managed.rec) {
    const rec = managed.rec;
    if (managed.stopReason === "idle") {
      if (rec.stopping === managed) rec.stopping = null;
    } else if (rec.managed === managed) {
      removeManagedSession(rec);
    }
  }
  managed.resolveExit?.();
}

async function startManagedSession(conn, id, { cwd, name, sessionPath }) {
  const managed = spawnManagedPi(cwd, name, sessionPath);
  let state;
  try {
    state = await managedRpc(managed, { type: "get_state" }, 30000);
    if (!state || typeof state.sessionId !== "string") throw new Error("pi did not return the session state");
  } catch (err) {
    try {
      managed.child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
    throw err;
  }
  // A session with this id may already be live (TUI tab, duplicate resume).
  // Reuse it instead of shadowing it with a duplicate process.
  if (sessions.has(state.sessionId)) {
    try {
      managed.child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
    sendJson(conn, { type: "create_result", id, ok: true, sessionId: state.sessionId });
    return;
  }
  let messages = [];
  try {
    const messagesData = await managedRpc(managed, { type: "get_messages" }, 30000);
    messages = Array.isArray(messagesData.messages)
      ? messagesData.messages.filter((m) => m && m.role !== "system")
      : [];
  } catch {
    messages = [];
  }
  const model = state.model
    ? { provider: state.model.provider, id: state.model.id, name: state.model.name || state.model.id }
    : null;
  const rec = {
    info: {
      id: state.sessionId,
      name: state.sessionName || undefined,
      cwd,
      model,
      thinkingLevel: state.thinkingLevel,
      busy: Boolean(state.isStreaming),
      uiPrompt: null,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      hostname: os.hostname(),
      pid: managed.child.pid,
      sessionFile: state.sessionFile,
    },
    messages,
    ext: null,
    managed,
    sleeping: false,
    stopping: null,
    waking: null,
    idleTimer: null,
    subscribers: new Set(),
    removeTimer: null,
    runActive: Boolean(state.isStreaming),
  };
  managed.rec = rec;
  sessions.set(state.sessionId, rec);
  touchIdleTimer(rec);
  broadcastSessions();
  sendJson(conn, { type: "create_result", id, ok: true, sessionId: state.sessionId });
}

async function handleCreateSession(conn, msg) {
  const id = msg.id;
  if (!id) return;
  try {
    const raw = typeof msg.cwd === "string" ? msg.cwd.trim() : "";
    if (!raw) throw new Error("Provide the project folder");
    const expanded = raw === "~" || raw.startsWith("~/") ? path.join(os.homedir(), raw.slice(1)) : raw;
    const cwd = path.resolve(expanded);
    let stat;
    try {
      stat = fs.statSync(cwd);
    } catch {
      throw new Error(`Folder not found: ${cwd}`);
    }
    if (!stat.isDirectory()) throw new Error(`Not a folder: ${cwd}`);
    await startManagedSession(conn, id, {
      cwd,
      name: typeof msg.name === "string" ? msg.name.trim() || undefined : undefined,
    });
  } catch (err) {
    sendJson(conn, { type: "create_result", id, ok: false, error: (err && err.message) || String(err) });
  }
}

async function handleResumeSession(conn, msg) {
  const id = msg.id;
  if (!id) return;
  try {
    const sessionPath = path.resolve(String(msg.sessionPath || ""));
    if (!isAllowedSessionFile(sessionPath)) throw new Error("Invalid session file");
    const live = [...sessions.values()].find(
      (rec) => rec.info.sessionFile && path.resolve(rec.info.sessionFile) === sessionPath,
    );
    if (live) {
      sendJson(conn, { type: "create_result", id, ok: true, sessionId: live.info.id });
      return;
    }
    const summary = parseSavedSession(sessionPath);
    if (!summary || !summary.cwd) throw new Error("Session has no working folder");
    let stat;
    try {
      stat = fs.statSync(summary.cwd);
    } catch {
      throw new Error(`The session folder no longer exists: ${summary.cwd}`);
    }
    if (!stat.isDirectory()) throw new Error(`The session folder is not a directory: ${summary.cwd}`);
    await startManagedSession(conn, id, { cwd: summary.cwd, sessionPath });
  } catch (err) {
    sendJson(conn, { type: "create_result", id, ok: false, error: (err && err.message) || String(err) });
  }
}

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function parsePromptImages(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error("Invalid image attachments");
  if (raw.length > 8) throw new Error("Too many images (maximum 8)");
  return raw.map((item) => {
    if (!item || typeof item !== "object") throw new Error("Invalid image");
    let mimeType = typeof item.mimeType === "string" ? item.mimeType.toLowerCase() : "image/png";
    if (mimeType === "image/jpg") mimeType = "image/jpeg";
    if (!ALLOWED_IMAGE_MIME.has(mimeType)) throw new Error(`Unsupported image format: ${mimeType}`);
    const data = typeof item.data === "string" ? item.data.replace(/\s+/g, "") : "";
    if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new Error("Invalid image data");
    if (data.length > 12 * 1024 * 1024) throw new Error("Image too large");
    return { type: "image", data, mimeType };
  });
}

const MAX_PROMPT_FILES = 8;
const MAX_PROMPT_FILE_BASE64 = 28 * 1024 * 1024;
const MAX_PROMPT_FILES_TOTAL_BASE64 = 30 * 1024 * 1024;

function sanitizeUploadName(raw) {
  const base = path.basename(String(raw || "").replace(/\\/g, "/"));
  const cleaned = base
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return (cleaned || "file").slice(0, 180);
}

function formatUploadSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parsePromptFiles(raw) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error("Invalid file attachments");
  if (raw.length > MAX_PROMPT_FILES) throw new Error(`Too many files (maximum ${MAX_PROMPT_FILES})`);
  let totalBase64 = 0;
  return raw.map((item) => {
    if (!item || typeof item !== "object") throw new Error("Invalid file attachment");
    const rawName = typeof item.name === "string" ? item.name.trim() : "";
    if (!rawName) throw new Error("File attachment needs a name");
    if (rawName.length > 180) throw new Error("File name too long");
    const name = sanitizeUploadName(rawName);
    const rawMime = typeof item.mimeType === "string" ? item.mimeType.trim().toLowerCase() : "";
    const mimeType = (rawMime || "application/octet-stream").slice(0, 120);
    const data = typeof item.data === "string" ? item.data.replace(/\s+/g, "") : "";
    if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new Error(`Invalid file data: ${name}`);
    if (data.length > MAX_PROMPT_FILE_BASE64) throw new Error(`File too large (maximum 20 MB): ${name}`);
    totalBase64 += data.length;
    if (totalBase64 > MAX_PROMPT_FILES_TOTAL_BASE64) throw new Error("Attachments are too large (maximum 22 MB total)");
    const buffer = Buffer.from(data, "base64");
    if (!buffer.length) throw new Error(`File is empty: ${name}`);
    return { name, mimeType, buffer, bytes: buffer.length };
  });
}

async function preparePromptCommand(sessionId, command) {
  if (!command || typeof command !== "object") return command;
  if (command.files === undefined) return command;
  const files = parsePromptFiles(command.files);
  const { files: _files, ...rest } = command;
  if (files.length === 0) return rest;
  const sessionKey = String(sessionId || "session").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) || "session";
  const batch = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const dir = path.join(STATE_DIR, "uploads", sessionKey, batch);
  try {
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
  } catch (err) {
    throw new Error(`Could not create attachments folder: ${(err && err.message) || String(err)}`);
  }
  const usedNames = new Set();
  const saved = [];
  for (const file of files) {
    const ext = path.extname(file.name);
    const stem = file.name.slice(0, Math.max(1, file.name.length - ext.length)) || "file";
    let name = file.name;
    let counter = 2;
    while (usedNames.has(name.toLowerCase())) {
      name = `${stem}-${counter}${ext}`;
      counter += 1;
    }
    usedNames.add(name.toLowerCase());
    const target = path.join(dir, name);
    try {
      await fs.promises.writeFile(target, file.buffer, { mode: 0o600 });
    } catch (err) {
      throw new Error(`Could not save attachment ${file.name}: ${(err && err.message) || String(err)}`);
    }
    saved.push({ name, path: target, bytes: file.bytes, mimeType: file.mimeType });
  }
  const baseText = typeof rest.text === "string" ? rest.text : "";
  const list = saved
    .map((file) => `- ${file.name} (${file.mimeType || "file"}, ${formatUploadSize(file.bytes)}): ${file.path}`)
    .join("\n");
  const header = "Attached files saved on the computer:";
  const text = baseText.trim() ? `${baseText}\n\n${header}\n${list}` : `${header}\n${list}`;
  return { ...rest, text };
}

async function handleManagedCommand(conn, rec, id, command) {
  const managed = rec.managed;
  try {
    let data;
    switch (command?.name) {
      case "ping":
        break;
      case "list_commands": {
        const result = await managedRpc(managed, { type: "get_commands" }, 30000);
        data = { commands: mergeBuiltinCommands(result?.commands) };
        break;
      }
      case "list_models": {
        const result = await managedRpc(managed, { type: "get_available_models" }, 30000);
        data = {
          models: (result?.models || []).map((m) => ({
            provider: m.provider,
            id: m.id,
            name: m.name || m.id,
            reasoning: Boolean(m.reasoning),
          })),
        };
        break;
      }
      case "set_model": {
        const provider = typeof command.provider === "string" ? command.provider : "";
        const modelId = typeof command.id === "string" ? command.id : "";
        if (!provider || !modelId) throw new Error("Invalid model");
        await managedRpc(managed, { type: "set_model", provider, modelId }, 30000);
        const model = {
          provider,
          id: modelId,
          name: typeof command.modelName === "string" && command.modelName ? command.modelName : modelId,
        };
        rec.info.model = model;
        rec.info.updatedAt = Date.now();
        dispatchEvent(rec, { type: "model_select", model });
        broadcastSessions();
        sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
        data = { model };
        break;
      }
      case "set_name": {
        const name = typeof command.sessionName === "string" ? command.sessionName.trim() : "";
        if (!name) throw new Error("Provide a session name");
        await managedRpc(managed, { type: "set_session_name", name }, 30000);
        rec.info.updatedAt = Date.now();
        dispatchEvent(rec, { type: "session_info_changed", name });
        broadcastSessions();
        sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
        break;
      }
      case "set_thinking_level": {
        const level = typeof command.level === "string" ? command.level.toLowerCase() : "";
        if (!level) throw new Error("Provide a thinking level");
        await managedRpc(managed, { type: "set_thinking_level", level }, 30000);
        let actual = level;
        try {
          const st = await managedRpc(managed, { type: "get_state" }, 10000);
          if (st && typeof st.thinkingLevel === "string") actual = st.thinkingLevel;
        } catch {
          /* keep the requested level */
        }
        rec.info.thinkingLevel = actual;
        rec.info.updatedAt = Date.now();
        dispatchEvent(rec, { type: "thinking_level_select", level: actual });
        broadcastSessions();
        sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
        data = { level: actual };
        break;
      }
      case "prompt": {
        const prepared = await preparePromptCommand(rec.info.id, command);
        const text = typeof prepared.text === "string" ? prepared.text : "";
        const images = parsePromptImages(prepared.images);
        if (!text.trim() && images.length === 0) throw new Error("Empty message");
        const behavior = prepared.behavior === "followUp" ? "followUp" : "steer";
        const cmd = { type: "prompt", message: text };
        if (images.length) cmd.images = images;
        if (rec.info.busy) cmd.streamingBehavior = behavior;
        try {
          await managedRpc(managed, cmd, 30000);
        } catch (err) {
          if (!cmd.streamingBehavior && /stream|busy|running/i.test(err.message || "")) {
            await managedRpc(
              managed,
              { type: "prompt", message: text, ...(images.length ? { images } : {}), streamingBehavior: behavior },
              30000,
            );
          } else {
            throw err;
          }
        }
        break;
      }
      case "abort":
        await managedRpc(managed, { type: "abort" }, 60000);
        break;
      case "compact": {
        const cmd = { type: "compact" };
        if (typeof command.instructions === "string" && command.instructions.trim()) {
          cmd.customInstructions = command.instructions.trim();
        }
        data = await managedRpc(managed, cmd, 180000);
        break;
      }
      default:
        throw new Error(`Unknown command: ${command?.name}`);
    }
    sendJson(conn, { type: "cmd_result", id, ok: true, data });
    touchIdleTimer(rec);
  } catch (err) {
    sendJson(conn, { type: "cmd_result", id, ok: false, error: (err && err.message) || String(err) });
    touchIdleTimer(rec);
  }
}

function dialogResponsePayload(kind, response) {
  if (!response || response.cancelled) return { cancelled: true };
  if (kind === "confirm") return { confirmed: Boolean(response.confirmed) };
  return { value: typeof response.value === "string" ? response.value : "" };
}

function handleDialogResponse(conn, msg) {
  const requestId = typeof msg.requestId === "string" ? msg.requestId : "";
  const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
  if (!requestId) return;
  if (!rec) {
    sendJson(conn, { type: "dialog_result", id: requestId, requestId, ok: false, error: "Session unavailable" });
    return;
  }
  if (rec.managed) {
    const dialog = rec.managed.pendingDialogs.get(requestId);
    if (!dialog) {
      sendJson(conn, { type: "dialog_result", id: requestId, requestId, ok: false, error: "Este pedido expirou" });
      return;
    }
    const reply = { type: "extension_ui_response", id: requestId, ...dialogResponsePayload(dialog.kind, msg.response) };
    rec.managed.write(reply);
    clearManagedDialog(rec, requestId);
    sendJson(conn, { type: "dialog_result", id: requestId, requestId, ok: true });
    return;
  }
  if (rec.ext) {
    rec.ext.ws.sendJson({ type: "dialog_response", requestId, response: msg.response || {} });
    if (rec.info.uiPrompt && rec.info.uiPrompt.requestId === requestId) {
      rec.info.uiPrompt = null;
      rec.info.updatedAt = Date.now();
      sendToSubscribers(rec.info.id, {
        type: "event",
        sessionId: rec.info.id,
        event: { type: "ui_dialog_closed", requestId },
      });
      sendToSubscribers(rec.info.id, { type: "session_state", sessionId: rec.info.id, state: summaryOf(rec) });
      broadcastSessions();
    }
    sendJson(conn, { type: "dialog_result", id: requestId, requestId, ok: true });
    return;
  }
  sendJson(conn, { type: "dialog_result", id: requestId, requestId, ok: false, error: "Session does not support dialogs" });
}

// ---------------------------------------------------------------------------
// Commands, @file search and saved sessions
// ---------------------------------------------------------------------------

function builtinCommands() {
  return [
    { name: "new", description: "Start a new session in this folder", source: "builtin" },
    { name: "resume", description: "Open a saved session from this folder", source: "builtin" },
    { name: "model", description: "Change the session model", source: "builtin" },
    { name: "thinking", description: "Adjust the thinking level", source: "builtin" },
    { name: "compact", description: "Compact the context (optional: instructions)", source: "builtin" },
    { name: "name", description: "Rename the session: /name <name>", source: "builtin" },
    { name: "abort", description: "Abort the current run", source: "builtin" },
  ];
}

function mergeBuiltinCommands(commands) {
  const builtins = builtinCommands();
  const list = builtins.slice();
  const names = new Set(list.map((b) => b.name));
  for (const command of Array.isArray(commands) ? commands : []) {
    if (!command?.name || names.has(command.name)) continue;
    names.add(command.name);
    list.push(command);
  }
  return list;
}

function sessionDirName(cwd) {
  return "--" + String(cwd).replace(/^[\\/]/, "").replace(/[\\/:]/g, "-") + "--";
}

/** @type {Map<string, {mtimeMs: number, size: number, summary: any}>} */
const sessionFileCache = new Map();

function parseSavedSession(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return null;
  }
  const cached = sessionFileCache.get(file);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.summary;
  let content = "";
  try {
    if (stat.size > 8 * 1024 * 1024) {
      const fd = fs.openSync(file, "r");
      const head = Buffer.alloc(64 * 1024);
      const hn = fs.readSync(fd, head, 0, head.length, 0);
      const tail = Buffer.alloc(4 * 1024 * 1024);
      const tn = fs.readSync(fd, tail, 0, tail.length, Math.max(0, stat.size - tail.length));
      fs.closeSync(fd);
      content = head.subarray(0, hn).toString("utf8") + "\n" + tail.subarray(0, tn).toString("utf8");
    } else {
      content = fs.readFileSync(file, "utf8");
    }
  } catch {
    return null;
  }
  let id = "";
  let cwd = "";
  let name;
  let preview = "";
  let firstUser = "";
  let messageCount = 0;
  let model = null;
  for (const line of content.split("\n")) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type === "session") {
      id = entry.id || id;
      cwd = entry.cwd || cwd;
    } else if (entry.type === "session_info") {
      if (typeof entry.name === "string") name = entry.name;
      else if (entry.name == null) name = undefined;
    } else if (entry.type === "model_change" && entry.modelId) {
      model = { provider: entry.provider, id: entry.modelId, name: entry.modelId };
    } else if (entry.type === "message") {
      const message = entry.message;
      if (!message || message.role === "system") continue;
      if (message.role === "user" || message.role === "assistant") messageCount++;
      if (message.role === "assistant") {
        if (message.model) {
          model = { provider: message.provider, id: message.model, name: message.model };
        }
        if (Array.isArray(message.content)) {
          for (let i = message.content.length - 1; i >= 0; i--) {
            const block = message.content[i];
            if (block?.type === "text" && block.text && block.text.trim()) {
              const text = cleanPreview(block.text);
              if (text) {
                preview = text.slice(0, 140);
                break;
              }
            }
          }
        }
      } else if (message.role === "user") {
        const text = cleanPreview(textOfContent(message.content));
        if (text) {
          if (!firstUser) firstUser = text.slice(0, 140);
          preview = text.slice(0, 140);
        }
      }
    }
  }
  const summary = {
    path: file,
    id: id || path.basename(file, ".jsonl"),
    cwd,
    name: name || undefined,
    preview: preview || firstUser,
    messageCount,
    model,
    updatedAt: stat.mtimeMs,
    createdAt: stat.birthtimeMs || stat.mtimeMs,
  };
  sessionFileCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, summary });
  return summary;
}

function isAllowedSessionFile(file) {
  const resolved = path.resolve(file);
  const root = path.resolve(SESSIONS_ROOT);
  if (!resolved.startsWith(root + path.sep)) return false;
  if (!resolved.endsWith(".jsonl")) return false;
  try {
    return fs.statSync(resolved).isFile();
  } catch {
    return false;
  }
}

function collectSessionFiles(cwdFilter) {
  const files = new Set();
  const addDir = (dir) => {
    try {
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith(".jsonl")) files.add(path.join(dir, name));
      }
    } catch {
      /* missing dir */
    }
  };
  if (cwdFilter) {
    // Default layout groups sessions by cwd under the root; an explicit
    // session dir override (PI_CODING_AGENT_SESSION_DIR / --session-dir) stores
    // files flat at the root. Support both.
    addDir(path.join(SESSIONS_ROOT, sessionDirName(cwdFilter)));
    addDir(SESSIONS_ROOT);
  } else {
    addDir(SESSIONS_ROOT);
    try {
      for (const entry of fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true })) {
        if (entry.isDirectory()) addDir(path.join(SESSIONS_ROOT, entry.name));
      }
    } catch {
      /* no sessions root */
    }
  }
  return [...files];
}

function listSavedSessions(cwdFilter) {
  const files = collectSessionFiles(cwdFilter);
  const liveRecords = [...sessions.values()];
  const list = [];
  for (const file of files) {
    const summary = parseSavedSession(file);
    if (!summary) continue;
    if (cwdFilter && summary.cwd && path.resolve(summary.cwd) !== path.resolve(cwdFilter)) continue;
    const live = liveRecords.find(
      (rec) =>
        (rec.info.sessionFile && path.resolve(rec.info.sessionFile) === path.resolve(file)) ||
        rec.info.id === summary.id,
    );
    if (summary.messageCount === 0 && !live) continue;
    list.push({ ...summary, live: Boolean(live), liveSessionId: live?.info.id });
  }
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  return list.slice(0, 60);
}

const FILE_IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  "coverage",
  ".turbo",
  ".cache",
  ".venv",
  "venv",
  "target",
  "vendor",
  ".idea",
  ".pi",
]);
/** @type {Map<string, {at: number, files: string[]}>} */
const fileIndexCache = new Map();

function walkProjectFiles(cwd) {
  const out = [];
  const stack = [{ dir: cwd, depth: 0 }];
  while (stack.length && out.length < 4000) {
    const { dir, depth } = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (out.length >= 4000) break;
      if (entry.isDirectory()) {
        if (entry.name.startsWith(".") || FILE_IGNORED_DIRS.has(entry.name)) continue;
        if (depth < 7) stack.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
      } else if (entry.isFile()) {
        out.push(path.relative(cwd, path.join(dir, entry.name)).split(path.sep).join("/"));
      }
    }
  }
  return out;
}

function getFileIndex(cwd) {
  const cached = fileIndexCache.get(cwd);
  if (cached && Date.now() - cached.at < 20000) return cached.files;
  let files = null;
  try {
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd,
      encoding: "utf8",
      timeout: 1500,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
    files = out
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    files = null;
  }
  if (!files || files.length === 0) files = walkProjectFiles(cwd);
  files = [...new Set(files)].slice(0, 5000);
  fileIndexCache.set(cwd, { at: Date.now(), files });
  return files;
}

function fuzzyFiles(cwd, query, limit = 12) {
  let files;
  try {
    if (!fs.statSync(cwd).isDirectory()) return [];
    files = getFileIndex(cwd);
  } catch {
    return [];
  }
  const q = String(query || "").trim().toLowerCase();
  const toResult = (file) => ({ path: file, name: path.basename(file) });
  if (!q) return files.slice(0, limit).map(toResult);
  const scored = [];
  for (const file of files) {
    const lower = file.toLowerCase();
    const base = path.basename(lower);
    const idx = lower.indexOf(q);
    if (idx >= 0) {
      let score = 30;
      if (base.startsWith(q)) score = 100;
      else if (base.includes(q)) score = 75;
      else if (idx === lower.length - base.length) score = 85;
      score -= Math.min(20, idx / 5);
      scored.push({ file, score });
      continue;
    }
    // subsequence match (fuzzy): "srva" matches "src/verifyAuth.ts"
    let qi = 0;
    let gaps = 0;
    let last = -1;
    for (let i = 0; i < lower.length && qi < q.length; i++) {
      if (lower[i] === q[qi]) {
        if (last >= 0) gaps += i - last - 1;
        last = i;
        qi++;
      }
    }
    if (qi === q.length) scored.push({ file, score: 12 - Math.min(11, gaps / 8) });
  }
  scored.sort((a, b) => b.score - a.score || a.file.length - b.file.length);
  return scored.slice(0, limit).map((x) => toResult(x.file));
}

function listProjects() {
  const projects = [];
  const seen = new Set();
  const sessionsRoot = SESSIONS_ROOT;
  try {
    const files = [];
    for (const dirEntry of fs.readdirSync(sessionsRoot, { withFileTypes: true })) {
      if (!dirEntry.isDirectory()) continue;
      const dir = path.join(sessionsRoot, dirEntry.name);
      let names = [];
      try {
        names = fs.readdirSync(dir);
      } catch {
        continue;
      }
      for (const name of names) {
        if (!name.endsWith(".jsonl")) continue;
        const full = path.join(dir, name);
        try {
          files.push({ full, mtime: fs.statSync(full).mtimeMs });
        } catch {
          /* skip */
        }
      }
    }
    files.sort((a, b) => b.mtime - a.mtime);
    for (const file of files.slice(0, 150)) {
      try {
        const fd = fs.openSync(file.full, "r");
        const buf = Buffer.alloc(4096);
        const bytes = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        const firstLine = buf.subarray(0, bytes).toString("utf8").split("\n")[0];
        const header = JSON.parse(firstLine);
        if (header?.type !== "session" || typeof header.cwd !== "string" || !header.cwd || seen.has(header.cwd)) continue;
        if (path.resolve(header.cwd) === path.resolve(os.homedir())) continue;
        seen.add(header.cwd);
        try {
          if (fs.statSync(header.cwd).isDirectory()) {
            projects.push({ path: header.cwd, name: path.basename(header.cwd) || header.cwd, lastUsed: file.mtime });
          }
        } catch {
          /* folder gone */
        }
      } catch {
        /* unreadable header */
      }
      if (projects.length >= 6) break;
    }
  } catch {
    /* no sessions yet */
  }
  const extras = [];
  for (const base of ["code-projects", "Projects"]) {
    const root = path.join(os.homedir(), base);
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules") continue;
        const full = path.join(root, entry.name);
        if (seen.has(full)) continue;
        seen.add(full);
        extras.push({ path: full, name: entry.name, lastUsed: 0 });
      }
    } catch {
      /* no such folder */
    }
  }
  extras.sort((a, b) => a.name.localeCompare(b.name));
  return [...projects, ...extras].slice(0, 12);
}

const execFileAsync = promisify(execFile);

async function runGit(cwd, args, timeout = 2500) {
  try {
    const { stdout, stderr } = await execFileAsync("git", args, {
      cwd,
      encoding: "utf8",
      timeout,
      maxBuffer: 2 * 1024 * 1024,
      windowsHide: true,
    });
    return { ok: true, stdout: String(stdout || ""), stderr: String(stderr || "") };
  } catch (err) {
    if (err && err.code === "ENOENT") return { ok: false, error: "Git is not installed on the computer." };
    const detail = String((err && (err.stderr || err.message)) || "").trim();
    return { ok: false, error: detail || "Git command failed." };
  }
}

async function collectGitDiff(cwd) {
  if (!cwd) return { ok: false, error: "Session has no working folder." };
  try {
    if (!fs.statSync(cwd).isDirectory()) return { ok: false, error: "Session folder is not a directory." };
  } catch {
    return { ok: false, error: "Session folder no longer exists." };
  }
  const inside = await runGit(cwd, ["rev-parse", "--is-inside-work-tree"]);
  if (!inside.ok || inside.stdout.trim() !== "true") {
    const notRepo = /not a git repository/i.test(inside.error || "");
    return { ok: false, error: notRepo ? "This project is not a Git repository." : inside.error || "Not a Git repository." };
  }
  const top = await runGit(cwd, ["rev-parse", "--show-toplevel"]);
  const repo = top.ok && top.stdout.trim() ? top.stdout.trim() : cwd;
  const branchRes = await runGit(repo, ["rev-parse", "--abbrev-ref", "HEAD"]);
  let branch = branchRes.ok ? branchRes.stdout.trim() : "HEAD";
  if (branch === "HEAD") {
    const short = await runGit(repo, ["rev-parse", "--short", "HEAD"]);
    branch = short.ok && short.stdout.trim() ? `detached@${short.stdout.trim()}` : "HEAD";
  }
  const statusRes = await runGit(repo, ["status", "--porcelain=v1", "-b", "--untracked-files=all"]);
  const files = [];
  let tracking = "";
  if (statusRes.ok) {
    for (const rawLine of statusRes.stdout.split("\n")) {
      const line = rawLine.replace(/\r$/, "");
      if (!line) continue;
      if (line.startsWith("## ")) {
        const header = line.slice(3).trim();
        const dot = header.indexOf("...");
        if (dot >= 0) tracking = header.slice(dot + 3).trim();
        else if (branch === "HEAD") branch = header.split(/\s/)[0] || branch;
        continue;
      }
      const code = line.slice(0, 2);
      const rawPath = line.slice(3).trim();
      if (!rawPath) continue;
      const pathPart = rawPath.includes(" -> ") ? rawPath.split(" -> ").pop() : rawPath;
      const cleanPath = pathPart.replace(/^"|"$/g, "");
      const staged = code !== "??" && code[0] !== " ";
      const unstaged = code === "??" || code[1] !== " ";
      files.push({ path: cleanPath, status: code === "??" ? "??" : code.trim() || "?", staged, unstaged });
      if (files.length >= 400) break;
    }
  }
  let diff = "";
  let diffError = "";
  const headDiff = await runGit(repo, ["diff", "HEAD", "--no-color", "--no-ext-diff", "--unified=3", "--find-renames"]);
  if (headDiff.ok) {
    diff = headDiff.stdout;
  } else {
    const cached = await runGit(repo, ["diff", "--cached", "--no-color", "--no-ext-diff", "--unified=3", "--find-renames"]);
    const work = await runGit(repo, ["diff", "--no-color", "--no-ext-diff", "--unified=3", "--find-renames"]);
    if (!cached.ok && !work.ok) diffError = headDiff.error || "Could not read git diff.";
    else diff = [cached.ok ? cached.stdout : "", work.ok ? work.stdout : ""].filter(Boolean).join("\n");
  }
  const MAX_DIFF = 140000;
  const truncated = diff.length > MAX_DIFF;
  if (truncated) diff = diff.slice(0, MAX_DIFF);
  return {
    ok: true,
    git: {
      branch,
      tracking,
      files,
      diff,
      truncated,
      clean: files.length === 0 && !diff.trim(),
      error: diffError || undefined,
      root: homeShortenPath(repo),
    },
  };
}

function homeShortenPath(value) {
  const home = os.homedir();
  if (home && value === home) return "~";
  if (home && value.startsWith(home + path.sep)) return "~" + value.slice(home.length);
  return value;
}

function handleAppMessage(conn, msg) {
  switch (msg.type) {
    case "subscribe": {
      const id = msg.sessionId;
      if (conn.sessionId) {
        const prev = sessions.get(conn.sessionId);
        if (prev && !conn.watched.has(prev.info.id)) prev.subscribers.delete(conn);
      }
      conn.sessionId = typeof id === "string" ? id : null;
      conn.subscriptions = new Set();
      const rec = conn.sessionId ? sessions.get(conn.sessionId) : null;
      if (rec) {
        rec.subscribers.add(conn);
        conn.subscriptions.add(rec);
        sendSessionDetail(conn, rec);
        if (rec.sleeping) {
          void wakeManagedSession(rec).catch((err) => {
            sendJson(conn, {
              type: "event",
              sessionId: rec.info.id,
              event: {
                type: "hub_notify",
                notifyType: "error",
                message: `Could not resume session: ${(err && err.message) || String(err)}`,
              },
            });
          });
        } else if (rec.managed) {
          touchIdleTimer(rec);
        }
      } else {
        sendJson(conn, { type: "session_missing", sessionId: conn.sessionId });
      }
      break;
    }
    case "unsubscribe": {
      if (conn.sessionId) {
        const prev = sessions.get(conn.sessionId);
        if (prev && !conn.watched.has(prev.info.id)) prev.subscribers.delete(conn);
      }
      conn.sessionId = null;
      conn.subscriptions = new Set();
      break;
    }
    case "watch_sessions": {
      const ids = Array.isArray(msg.sessionIds)
        ? [...new Set(msg.sessionIds.filter((id) => typeof id === "string" && id.trim()))].slice(0, 6)
        : [];
      const wanted = new Set(ids);
      for (const [oldId, oldRec] of conn.watched) {
        if (wanted.has(oldId)) continue;
        if (conn.sessionId !== oldId) oldRec.subscribers.delete(conn);
        conn.watched.delete(oldId);
      }
      for (const id of ids) {
        if (conn.watched.has(id)) continue;
        const rec = sessions.get(id);
        if (!rec) continue;
        conn.watched.set(id, rec);
        rec.subscribers.add(conn);
        sendJson(conn, { type: "watched_session", session: detailOf(rec) });
      }
      break;
    }
    case "set_pinned": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      const key = typeof msg.key === "string" ? msg.key.trim() : "";
      if (!key || key.length > 300) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Invalid session key" });
        break;
      }
      if (msg.pinned) {
        const nextPinned = new Set(prefs.pinned);
        nextPinned.add(key);
        prefs = {
          ...prefs,
          pinned: [...nextPinned].slice(-200),
          archived: prefs.archived.filter((item) => item !== key),
        };
      } else {
        prefs = { ...prefs, pinned: prefs.pinned.filter((item) => item !== key) };
      }
      savePrefs();
      broadcastPrefs();
      if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: true, prefs });
      break;
    }
    case "set_archived": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      const key = typeof msg.key === "string" ? msg.key.trim() : "";
      if (!key || key.length > 300) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Invalid session key" });
        break;
      }
      if (msg.archived) {
        const nextArchived = new Set(prefs.archived);
        nextArchived.add(key);
        prefs = {
          ...prefs,
          archived: [...nextArchived].slice(-200),
          pinned: prefs.pinned.filter((item) => item !== key),
        };
      } else {
        prefs = { ...prefs, archived: prefs.archived.filter((item) => item !== key) };
      }
      savePrefs();
      broadcastPrefs();
      if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: true, prefs });
      break;
    }
    case "set_project_hidden": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      const projectPath = typeof msg.path === "string" ? msg.path.trim() : "";
      if (!projectPath || projectPath.length > 1024) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Invalid project path" });
        break;
      }
      if (msg.hidden) {
        const nextHidden = new Set(prefs.hiddenProjects);
        nextHidden.add(projectPath);
        prefs = { ...prefs, hiddenProjects: [...nextHidden].slice(-200) };
      } else {
        prefs = { ...prefs, hiddenProjects: prefs.hiddenProjects.filter((item) => item !== projectPath) };
      }
      savePrefs();
      broadcastPrefs();
      if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: true, prefs });
      break;
    }
    case "set_folders": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      if (!Array.isArray(msg.folders)) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Invalid folders list" });
        break;
      }
      const folders = cleanFolders(msg.folders);
      prefs = {
        ...prefs,
        folders,
        sessionFolders: cleanSessionFolders(prefs.sessionFolders, folders),
      };
      savePrefs();
      broadcastPrefs();
      if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: true, prefs });
      break;
    }
    case "set_session_folder": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      const key = typeof msg.key === "string" ? msg.key.trim() : "";
      if (!key || key.length > 300) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Invalid session key" });
        break;
      }
      const rawFolderId = typeof msg.folderId === "string" ? msg.folderId.trim() : "";
      const folderId = rawFolderId || null;
      if (folderId && !prefs.folders.some((folder) => folder.id === folderId)) {
        if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Unknown folder" });
        break;
      }
      const nextSessionFolders = { ...prefs.sessionFolders };
      if (folderId) {
        if (!Object.prototype.hasOwnProperty.call(nextSessionFolders, key) && Object.keys(nextSessionFolders).length >= 500) {
          if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: false, error: "Too many organized sessions" });
          break;
        }
        nextSessionFolders[key] = folderId;
      } else {
        delete nextSessionFolders[key];
      }
      prefs = { ...prefs, sessionFolders: nextSessionFolders };
      savePrefs();
      broadcastPrefs();
      if (requestId) sendJson(conn, { type: "prefs_result", id: requestId, ok: true, prefs });
      break;
    }
    case "git_diff": {
      const requestId = typeof msg.id === "string" ? msg.id : null;
      const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
      if (!rec) {
        if (requestId) sendJson(conn, { type: "git_diff_result", id: requestId, ok: false, error: "Session unavailable" });
        break;
      }
      void collectGitDiff(rec.info.cwd).then((result) => {
        if (requestId) sendJson(conn, { type: "git_diff_result", id: requestId, ...result });
      });
      break;
    }
    case "cmd": {
      const id = typeof msg.id === "string" ? msg.id : null;
      if (!id) return;
      const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
      if (!rec) {
        sendJson(conn, { type: "cmd_result", id, ok: false, error: "Session unavailable" });
        return;
      }
      if (rec.sleeping) {
        void (async () => {
          try {
            await wakeManagedSession(rec);
            if (!rec.managed) throw new Error("Session unavailable");
            await handleManagedCommand(conn, rec, id, msg.command);
          } catch (err) {
            sendJson(conn, { type: "cmd_result", id, ok: false, error: (err && err.message) || String(err) });
          }
        })();
        return;
      }
      if (rec.managed) {
        touchIdleTimer(rec);
        void handleManagedCommand(conn, rec, id, msg.command);
        return;
      }
      if (!rec.ext) {
        sendJson(conn, { type: "cmd_result", id, ok: false, error: "Session unavailable" });
        return;
      }
      const forwardTerminalCommand = (command) => {
        const timer = setTimeout(
          () => {
            const pending = pendingCommands.get(id);
            if (!pending) return;
            pendingCommands.delete(id);
            sendJson(pending.app, { type: "cmd_result", id, ok: false, error: "Request timed out" });
          },
          command?.name === "compact" ? 180000 : 15000,
        );
        timer.unref?.();
        pendingCommands.set(id, { app: conn, timer, command });
        rec.ext.ws.sendJson({ type: "cmd", id, sessionId: rec.info.id, command });
      };
      if (msg.command?.name === "prompt" && msg.command?.files !== undefined) {
        void preparePromptCommand(rec.info.id, msg.command)
          .then((command) => {
            if (!rec.ext) {
              sendJson(conn, { type: "cmd_result", id, ok: false, error: "Session unavailable" });
              return;
            }
            forwardTerminalCommand(command);
          })
          .catch((err) => {
            sendJson(conn, { type: "cmd_result", id, ok: false, error: (err && err.message) || String(err) });
          });
        break;
      }
      forwardTerminalCommand(msg.command);
      break;
    }
    case "list_sessions":
      sendJson(conn, {
        type: "sessions_list",
        id: msg.id,
        sessions: listSavedSessions(typeof msg.cwd === "string" && msg.cwd ? msg.cwd : undefined),
      });
      break;
    case "notifications_since": {
      const rawAfter = Number(msg.after);
      const after = Number.isFinite(rawAfter) && rawAfter > 0 ? Math.floor(rawAfter) : 0;
      sendJson(conn, {
        type: "notifications",
        id: msg.id,
        cursor: notificationSeq,
        notifications: notifications.filter((item) => item.seq > after),
      });
      break;
    }
    case "resume_session":
      void handleResumeSession(conn, msg);
      break;
    case "list_files": {
      const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
      const cwd = rec?.info.cwd || (typeof msg.cwd === "string" ? msg.cwd : "");
      sendJson(conn, {
        type: "files",
        id: msg.id,
        files: cwd ? fuzzyFiles(cwd, typeof msg.query === "string" ? msg.query : "") : [],
      });
      break;
    }
    case "create_session":
      void handleCreateSession(conn, msg);
      break;
    case "close_session": {
      const id = typeof msg.id === "string" ? msg.id : null;
      const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
      if (!rec || (!rec.managed && !rec.sleeping)) {
        if (id) {
          sendJson(conn, {
            type: "cmd_result",
            id,
            ok: false,
            error: "Only sessions started from the phone can be ended here",
          });
        }
        break;
      }
      if (id) sendJson(conn, { type: "cmd_result", id, ok: true });
      if (rec.sleeping) {
        removeManagedSession(rec);
        break;
      }
      if (rec.idleTimer) {
        clearTimeout(rec.idleTimer);
        rec.idleTimer = null;
      }
      terminateManagedChild(rec.managed);
      break;
    }
    case "list_projects":
      sendJson(conn, { type: "projects", id: msg.id, projects: listProjects() });
      break;
    case "dialog_response":
      handleDialogResponse(conn, msg);
      break;
    case "ping":
      conn.ws.sendJson({ type: "pong" });
      break;
  }
}

function handleExtClose(conn) {
  if (conn.sessionId) detachExtSession(conn, conn.sessionId);
}

function handleAppClose(conn) {
  apps.delete(conn);
  for (const rec of conn.subscriptions) rec.subscribers.delete(conn);
  for (const rec of conn.watched.values()) rec.subscribers.delete(conn);
  conn.watched.clear();
  for (const [id, pending] of pendingCommands) {
    if (pending.app === conn) {
      clearTimeout(pending.timer);
      pendingCommands.delete(id);
    }
  }
}

// ---------------------------------------------------------------------------
// Static files + HTTP
// ---------------------------------------------------------------------------

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=300",
    };
    res.writeHead(200, headers);
    res.end(data);
  });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(WEB_DIST)) {
    res.writeHead(503, { "content-type": "text/html; charset=utf-8" });
    res.end(
      "<!doctype html><meta charset=utf-8><title>Pi Mobile</title><body style='font-family:system-ui;background:#0b0b10;color:#eee;padding:2rem'><h1>Pi Mobile</h1><p>The app has not been built yet. Run <code>npm run build</code> in the project folder.</p>",
    );
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    rel = "/";
  }
  if (rel === "/" || rel === "") rel = "/index.html";
  const candidate = path.resolve(WEB_DIST, "." + rel);
  if (!candidate.startsWith(WEB_DIST + path.sep) && candidate !== path.join(WEB_DIST, "index.html")) {
    res.writeHead(403, { "content-type": "text/plain" });
    res.end("Forbidden");
    return;
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    serveFile(res, candidate);
    return;
  }
  // SPA fallback for extensionless routes; missing assets get a real 404.
  if (path.extname(rel) === "") {
    serveFile(res, path.join(WEB_DIST, "index.html"));
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url || "/", "http://localhost");
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  const pathname = url.pathname;
  if (pathname === "/health") {
    // The native shell (Capacitor) loads the app from http://localhost, so /health
    // is a cross-origin request from the phone app's WebView. Keep it CORS-open.
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, HEAD, OPTIONS",
      "access-control-allow-headers": "*",
      "access-control-max-age": "600",
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    const body = JSON.stringify({
      ok: true,
      service: "pi-mobile-hub",
      version: VERSION,
      port: server.address()?.port,
      pid: process.pid,
      sessions: sessions.size,
    });
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...cors,
    });
    res.end(body);
    return;
  }
  if (pathname === "/notifications") {
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, HEAD, OPTIONS",
      "access-control-allow-headers": "*",
      "access-control-max-age": "600",
    };
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { ...cors, "content-type": "text/plain; charset=utf-8" });
      res.end("Method not allowed");
      return;
    }
    if (!tokenMatches(url.searchParams.get("token") || "")) {
      res.writeHead(401, { ...cors, "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: false, error: "unauthorized" }));
      return;
    }
    const baseline = url.searchParams.get("baseline") === "1";
    const rawAfter = Number(url.searchParams.get("after") || "0");
    const after = Number.isFinite(rawAfter) && rawAfter > 0 ? Math.floor(rawAfter) : 0;
    const list = baseline ? [] : notifications.filter((item) => item.seq > after);
    const payload = JSON.stringify({
      ok: true,
      cursor: notificationSeq,
      activeSessions: sessions.size,
      notifications: list,
    });
    res.writeHead(200, {
      ...cors,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    });
    if (req.method === "HEAD") res.end();
    else res.end(payload);
    return;
  }
  // The APK is distributed through GitHub Releases, not served by the hub.
  if (pathname === "/pi-mobile.apk" || pathname === "/download/pi-mobile.apk") {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "content-type": "text/plain" });
      res.end("Method not allowed");
      return;
    }
    res.writeHead(302, {
      location: APK_URL,
      "cache-control": "no-cache",
    });
    res.end();
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain" });
    res.end("Method not allowed");
    return;
  }
  serveStatic(req, res, pathname);
});

server.on("upgrade", (req, socket, head) => {
  let url;
  try {
    url = new URL(req.url || "/", "http://localhost");
  } catch {
    socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
    socket.destroy();
    return;
  }
  const pathname = url.pathname;
  const key = req.headers["sec-websocket-key"];
  const upgrade = String(req.headers["upgrade"] || "").toLowerCase();
  if (upgrade !== "websocket" || typeof key !== "string") {
    socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
    socket.destroy();
    return;
  }
  const token = url.searchParams.get("token") || "";
  const isExt = pathname === "/ext";
  const isApp = pathname === "/ws";
  if (!isExt && !isApp) {
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
    return;
  }
  // Extensions only run on this machine, so loopback connections are trusted even without a token
  // (recovers cleanly if the state directory was reset while the hub kept running).
  // Phone apps must present the full token or the short pairing code.
  const remote = String(socket.remoteAddress || "");
  const isLoopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  const authorized = isExt ? token === TOKEN || isLoopback : tokenMatches(token);
  if (!authorized) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  const ws = new WSConn(socket, pathname);
  if (head && head.length) ws._onData(head);

  if (isExt) {
    const conn = new ExtConn(ws);
    ws.onText = (text) => {
      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }
      try {
        handleExtMessage(conn, msg);
      } catch (err) {
        console.error("[hub] ext message error", err);
      }
    };
    ws.onClose = () => handleExtClose(conn);
  } else {
    const conn = new AppConn(ws);
    apps.add(conn);
    ws.onText = (text) => {
      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }
      try {
        handleAppMessage(conn, msg);
      } catch (err) {
        console.error("[hub] app message error", err);
      }
    };
    ws.onClose = () => handleAppClose(conn);
    const list = [...sessions.values()].map(summaryOf).sort((a, b) => b.updatedAt - a.updatedAt);
    ws.sendJson({
      type: "hello",
      version: VERSION,
      hostname: os.hostname(),
      sessions: list,
      notificationCursor: notificationSeq,
      notificationEpoch: NOTIFICATION_EPOCH,
      prefs,
    });
  }
});

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

function writeState(port) {
  ensureStateDir();
  const state = {
    port,
    token: TOKEN,
    pairCode: PAIR_CODE,
    pid: process.pid,
    version: VERSION,
    startedAt: new Date().toISOString(),
    lanUrls: lanUrls(port),
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  return state;
}

function removeStateIfOurs() {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (raw.pid === process.pid) fs.unlinkSync(STATE_FILE);
  } catch {
    /* ignore */
  }
}

async function alreadyRunning() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(700) });
    const data = await res.json();
    return data?.service === "pi-mobile-hub";
  } catch {
    return false;
  }
}

async function main() {
  if (await alreadyRunning()) {
    // Another hub already owns the port.
    process.exit(0);
  }
  server.on("error", (err) => {
    console.error(`[hub] server error: ${err.message}`);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    try {
      fs.rmSync(STOP_FILE, { force: true });
    } catch {
      /* ignore */
    }
    const state = writeState(PORT);
    const log = [
      `pi-mobile hub v${VERSION} listening on ${HOST}:${PORT}`,
      `pair code: ${PAIR_CODE}`,
      ...state.lanUrls.map((u) => `open: ${u}`),
    ].join("\n");
    console.log(log);
    try {
      fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${log.replace(/\n/g, "\n  ")}\n`);
    } catch {
      /* ignore */
    }
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const children = [...managedChildren].filter((managed) => managed.alive);
    if (children.length === 0) {
      removeStateIfOurs();
      process.exit(0);
      return;
    }
    for (const managed of children) {
      if (managed.killTimer) clearTimeout(managed.killTimer);
      try {
        managed.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }
    const forceTimer = setTimeout(() => {
      for (const managed of managedChildren) {
        try {
          managed.child.kill("SIGKILL");
        } catch {
          /* ignore */
        }
      }
    }, 1500);
    forceTimer.unref?.();
    const hardStop = setTimeout(() => {
      clearTimeout(forceTimer);
      removeStateIfOurs();
      process.exit(0);
    }, 3000);
    hardStop.unref?.();
    Promise.allSettled(children.map((managed) => managed.exitPromise || Promise.resolve())).then(() => {
      clearTimeout(forceTimer);
      clearTimeout(hardStop);
      removeStateIfOurs();
      process.exit(0);
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[hub] fatal", err);
  process.exit(1);
});
