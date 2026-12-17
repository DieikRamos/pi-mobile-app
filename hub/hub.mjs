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
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WEB_DIST = path.join(ROOT, "web", "dist");
const VERSION = "0.1.0";
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME = 16 * 1024 * 1024;

const STATE_DIR = process.env.PI_MOBILE_STATE_DIR || path.join(os.homedir(), ".pi", "agent", "mobile-bridge");
const TOKEN_FILE = path.join(STATE_DIR, "token");
const STATE_FILE = path.join(STATE_DIR, "state.json");
const LOG_FILE = path.join(STATE_DIR, "hub.log");
const PORT = Number(process.env.PI_MOBILE_PORT || 8787);
const HOST = process.env.PI_MOBILE_HOST || "0.0.0.0";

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
    pid: info.pid,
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
        subscribers: prev?.subscribers || new Set(),
        removeTimer: null,
      };
      sessions.set(info.id, rec);
      for (const sub of [...rec.subscribers]) {
        if (!apps.has(sub)) rec.subscribers.delete(sub);
      }
      broadcastSessions();
      for (const app of rec.subscribers) sendSessionDetail(app, rec);
      break;
    }
    case "event": {
      if (!conn.sessionId) return;
      const rec = sessions.get(conn.sessionId);
      if (!rec || rec.ext !== conn) return;
      const event = msg.event;
      if (!event || typeof event !== "object") return;
      applyExtensionEvent(rec, event);
      sendToSubscribers(rec.info.id, { type: "event", sessionId: rec.info.id, event });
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
      if (typeof state.busy === "boolean") rec.info.busy = state.busy;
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
      sendJson(pending.app, { type: "cmd_result", id: msg.id, ok: Boolean(msg.ok), error: msg.error });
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
        if (app.subscriptions.has(current)) app.subscriptions.delete(current);
        if (app.sessionId === sessionId) {
          sendJson(app, { type: "session_removed", sessionId });
        }
      }
    }
  }, 2500);
  rec.removeTimer.unref?.();
  sendToSubscribers(sessionId, { type: "session_state", sessionId, state: { ...summaryOf(rec), offline: true } });
}

function handleAppMessage(conn, msg) {
  switch (msg.type) {
    case "subscribe": {
      const id = msg.sessionId;
      if (conn.sessionId) {
        const prev = sessions.get(conn.sessionId);
        prev?.subscribers.delete(conn);
      }
      conn.sessionId = typeof id === "string" ? id : null;
      conn.subscriptions = new Set();
      const rec = conn.sessionId ? sessions.get(conn.sessionId) : null;
      if (rec) {
        rec.subscribers.add(conn);
        conn.subscriptions.add(rec);
        sendSessionDetail(conn, rec);
      } else {
        sendJson(conn, { type: "session_missing", sessionId: conn.sessionId });
      }
      break;
    }
    case "unsubscribe": {
      if (conn.sessionId) {
        sessions.get(conn.sessionId)?.subscribers.delete(conn);
      }
      conn.sessionId = null;
      conn.subscriptions = new Set();
      break;
    }
    case "cmd": {
      const id = typeof msg.id === "string" ? msg.id : null;
      if (!id) return;
      const rec = msg.sessionId ? sessions.get(msg.sessionId) : null;
      if (!rec || !rec.ext) {
        sendJson(conn, { type: "cmd_result", id, ok: false, error: "Sessão indisponível" });
        return;
      }
      const timer = setTimeout(() => {
        const pending = pendingCommands.get(id);
        if (!pending) return;
        pendingCommands.delete(id);
        sendJson(pending.app, { type: "cmd_result", id, ok: false, error: "Tempo esgotado" });
      }, 15000);
      timer.unref?.();
      pendingCommands.set(id, { app: conn, timer });
      rec.ext.ws.sendJson({ type: "cmd", id, sessionId: rec.info.id, command: msg.command });
      break;
    }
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
      "<!doctype html><meta charset=utf-8><title>Pi Mobile</title><body style='font-family:system-ui;background:#0b0b10;color:#eee;padding:2rem'><h1>Pi Mobile</h1><p>O app ainda não foi compilado. Rode <code>npm run build</code> na pasta do projeto.</p>",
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
    });
    res.end(body);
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

  const shutdown = () => {
    removeStateIfOurs();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error("[hub] fatal", err);
  process.exit(1);
});
