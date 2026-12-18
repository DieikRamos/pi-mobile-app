/**
 * Pi Mobile — pi extension.
 *
 * Bridges the live pi session to the Pi Mobile hub (hub/hub.mjs), which serves
 * the phone app on the local network. The extension:
 *   - makes sure the hub is running (spawns it detached when needed),
 *   - attaches this session to the hub with a transcript snapshot,
 *   - streams pi events (messages, tools, status) to the hub in real time,
 *   - executes commands coming from the phone (prompt, steer, follow-up, abort).
 *
 * Usage: /mobile  — prints the URL + pairing code to open on your phone.
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import qrcode from "qrcode-generator";

const STATE_DIR = process.env.PI_MOBILE_STATE_DIR || path.join(os.homedir(), ".pi", "agent", "mobile-bridge");
const STATE_FILE = path.join(STATE_DIR, "state.json");
const STOP_FILE = path.join(STATE_DIR, "stopped");
const DEFAULT_PORT = Number(process.env.PI_MOBILE_PORT || 8787);
const SERVICE = "pi-mobile-hub";
const ANDROID_APP_URL =
  process.env.PI_MOBILE_APP_URL || "https://github.com/offclocklabs/pi-mobile-app/releases/latest";

let extensionDir = process.cwd();
try {
  extensionDir = path.dirname(fileURLToPath(import.meta.url));
} catch {
  /* fall back to cwd */
}
const HUB_PATH = process.env.PI_MOBILE_HUB_PATH || path.resolve(extensionDir, "..", "hub", "hub.mjs");

type HubState = { port: number; token: string; pairCode?: string; lanUrls?: string[]; pid?: number; version?: string };

type SessionInfo = {
  id: string;
  name?: string;
  cwd: string;
  model: { provider?: string; id?: string; name?: string } | null;
  thinkingLevel?: string;
  busy: boolean;
  startedAt: number;
  hostname?: string;
  pid?: number;
  sessionFile?: string;
};

let activeCtx: ExtensionContext | null = null;
let activeInfo: SessionInfo | null = null;
let ws: WebSocket | null = null;
let attached = false;
let connecting = false;
let shuttingDown = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;
let hubPort = DEFAULT_PORT;
let hubToken = "";
let statusSet = false;
let warnedHub = false;
let sendUserMessageFn: ((content: any, options?: any) => void) | null = null;
let piApi: ExtensionAPI | null = null;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Compact terminal QR (Unicode half blocks, one char per module, two modules per row). */
function renderTerminalQr(text: string): string {
  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const margin = 2;
    const total = count + margin * 2;
    const isLight = (row: number, col: number): boolean => {
      if (row < margin || col < margin || row >= total - margin || col >= total - margin) return true;
      return !qr.isDark(row - margin, col - margin);
    };
    const lines: string[] = [];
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

function readState(): HubState | null {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (typeof raw?.port === "number" && typeof raw?.token === "string") return raw;
  } catch {
    /* missing or unreadable */
  }
  return null;
}

async function fetchHealth(port: number): Promise<any | null> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(800) });
    const data: any = await res.json();
    return data?.service === SERVICE ? data : null;
  } catch {
    return null;
  }
}

async function healthy(port: number): Promise<boolean> {
  return Boolean(await fetchHealth(port));
}

async function findHub(): Promise<{ port: number; info: any; state: HubState | null } | null> {
  const state = readState();
  const ports: number[] = [];
  if (state?.port) ports.push(state.port);
  if (!ports.includes(DEFAULT_PORT)) ports.push(DEFAULT_PORT);
  for (const port of ports) {
    const info = await fetchHealth(port);
    if (info) return { port, info, state: state?.port === port ? state : null };
  }
  return null;
}

function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function markServerStopped() {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(STOP_FILE, `${new Date().toISOString()}\n`);
  } catch {
    /* ignore */
  }
}

async function stopHub(): Promise<{ ok: boolean; pid?: number; alreadyStopped?: boolean; error?: string }> {
  markServerStopped();
  const hub = await findHub();
  const state = hub?.state || readState();
  const rawPid = hub?.info?.pid ?? state?.pid;
  const pid = Number.isInteger(Number(rawPid)) ? Number(rawPid) : 0;
  if (!hub || !pid || !pidAlive(pid)) return { ok: true, alreadyStopped: true };
  warnedHub = true;
  try {
    process.kill(pid, "SIGTERM");
  } catch (err) {
    if (!pidAlive(pid)) return { ok: true, alreadyStopped: true };
    return { ok: false, pid, error: (err as Error).message || String(err) };
  }
  const port = hub.port;
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    if (!pidAlive(pid) && !(await fetchHealth(port))) break;
  }
  if (pidAlive(pid)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      /* ignore */
    }
    await sleep(150);
  }
  return { ok: true, pid };
}

function serverStopped(): boolean {
  try {
    return fs.existsSync(STOP_FILE);
  } catch {
    return false;
  }
}

function clearStoppedMarker() {
  try {
    fs.rmSync(STOP_FILE, { force: true });
  } catch {
    /* ignore */
  }
}

async function ensureHub(forceStart = false): Promise<HubState> {
  if (forceStart) clearStoppedMarker();
  else if (serverStopped()) {
    throw new Error("Pi Mobile server is stopped. Run `/mobile-server start` (or `pi-mobile start`) to start it.");
  }
  const existing = readState();
  if (existing && (await healthy(existing.port))) return existing;

  // Spawn a detached hub; it exits immediately if another hub already owns the port.
  try {
    const child = spawn(process.execPath, [HUB_PATH], {
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        PI_MOBILE_PORT: String(DEFAULT_PORT),
        PI_MOBILE_STATE_DIR: STATE_DIR,
      },
    });
    child.unref();
  } catch (err) {
    throw new Error(`could not start the hub: ${(err as Error).message}`);
  }

  for (let i = 0; i < 40; i++) {
    await sleep(120);
    const st = readState();
    if (st && (await healthy(st.port))) return st;
    if (await healthy(DEFAULT_PORT)) {
      const fallback = readState();
      if (fallback) return fallback;
      // Hub is alive on the default port but its state file is missing: loopback /ext is accepted.
      return { port: DEFAULT_PORT, token: "" };
    }
  }
  throw new Error("the hub did not respond in time");
}

function localLanUrls(port: number): string[] {
  const interfaces = os.networkInterfaces();
  const virtualName = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|cilium|lxc|cni|flannel|podman)/i;
  const primary: string[] = [];
  const other: string[] = [];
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

function buildInfo(ctx: ExtensionContext): SessionInfo {
  const sm = ctx.sessionManager;
  const model = ctx.model;
  return {
    id: sm.getSessionId(),
    name: sm.getSessionName() || undefined,
    cwd: ctx.cwd || sm.getCwd(),
    model: model ? { provider: model.provider, id: model.id, name: (model as any).name || model.id } : null,
    thinkingLevel: ctx.thinkingLevel,
    busy: !ctx.isIdle(),
    startedAt: Date.now(),
    hostname: os.hostname(),
    pid: process.pid,
    sessionFile: sm.getSessionFile() || undefined,
  };
}

function buildSnapshot(ctx: ExtensionContext): any[] {
  const messages: any[] = [];
  let entries: any[] = [];
  try {
    entries = ctx.sessionManager.getBranch() as any[];
  } catch {
    entries = [];
  }
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.type === "message") {
      const msg = entry.message;
      if (msg && msg.role !== "system") messages.push(msg);
    } else if (entry.type === "compaction") {
      messages.push({
        role: "compactionSummary",
        summary: entry.summary,
        content: entry.summary,
        tokensBefore: entry.tokensBefore,
        timestamp: Date.parse(entry.timestamp) || Date.now(),
      });
    } else if (entry.type === "branch_summary") {
      messages.push({
        role: "branchSummary",
        summary: entry.summary,
        content: entry.summary,
        timestamp: Date.parse(entry.timestamp) || Date.now(),
      });
    } else if (entry.type === "custom_message" && entry.display !== false) {
      messages.push({
        role: "custom",
        customType: entry.customType,
        content: entry.content,
        display: entry.display,
        timestamp: Date.parse(entry.timestamp) || Date.now(),
      });
    }
  }
  return messages;
}

function rawSend(payload: unknown) {
  if (!ws || ws.readyState !== 1) return false;
  try {
    ws.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

function sendAttach() {
  if (!activeCtx || !activeInfo || !ws || ws.readyState !== 1) return;
  attached = true;
  reconnectAttempts = 0;
  rawSend({
    type: "attach",
    session: activeInfo,
    messages: buildSnapshot(activeCtx),
  });
  const text = (activeInfo.name || path.basename(activeInfo.cwd) || "pi") as string;
  setFooter(`📱 mobile · ${text.slice(0, 24)}`);
}

function sendState(patch: Partial<SessionInfo> = {}) {
  if (!activeInfo) return;
  activeInfo = { ...activeInfo, ...patch };
  if (!attached) return;
  rawSend({ type: "state", state: patch });
}

function sendEvent(event: Record<string, unknown> & { type: string }) {
  if (!attached || !activeCtx) return;
  rawSend({ type: "event", event });
}

function setFooter(text: string | undefined) {
  if (!activeCtx) return;
  try {
    activeCtx.ui.setStatus("pi-mobile", text);
    statusSet = Boolean(text);
  } catch {
    /* setStatus is best-effort */
  }
}

function scheduleReconnect() {
  if (shuttingDown || reconnectTimer || !activeSessionActive()) return;
  const delay = Math.min(5000, 800 + reconnectAttempts * 600);
  reconnectAttempts++;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectBridge();
  }, delay);
  reconnectTimer.unref?.();
}

function activeSessionActive(): boolean {
  return Boolean(activeInfo && activeCtx);
}

function disconnect() {
  attached = false;
  connecting = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const socket = ws;
  ws = null;
  if (socket) {
    try {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      socket.close();
    } catch {
      /* ignore */
    }
  }
}

async function connectBridge() {
  if (connecting || shuttingDown || !activeSessionActive()) return;
  connecting = true;
  try {
    const state = await ensureHub();
    hubPort = state.port;
    hubToken = state.token;
    if (!activeSessionActive()) return;

    const SocketImpl: any = (globalThis as any).WebSocket;
    if (!SocketImpl) throw new Error("WebSocket unavailable in this Node runtime");

    const socket = new SocketImpl(`ws://127.0.0.1:${hubPort}/ext?token=${encodeURIComponent(hubToken)}`);
    ws = socket;

    socket.onopen = () => {
      connecting = false;
      warnedHub = false;
      sendAttach();
    };
    socket.onmessage = (ev: any) => {
      if (typeof ev.data !== "string") return;
      let msg: any;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "cmd") void handleCommand(msg);
    };
    socket.onclose = () => {
      connecting = false;
      if (ws === socket) ws = null;
      attached = false;
      scheduleReconnect();
    };
    socket.onerror = () => {
      connecting = false;
      if (ws === socket) {
        try {
          socket.close();
        } catch {
          /* ignore */
        }
      }
    };
  } catch (err) {
    connecting = false;
    if (!warnedHub && activeCtx) {
      warnedHub = true;
      try {
        activeCtx.ui.notify(`Pi Mobile: ${(err as Error).message}`, "warning");
      } catch {
        /* ignore */
      }
    }
    scheduleReconnect();
  }
}

function cmdResult(id: string, ok: boolean, error?: string, data?: unknown) {
  rawSend({ type: "cmd_result", id, ok, error, ...(data !== undefined ? { data } : {}) });
}

function compactToolText(result: any): string {
  try {
    if (typeof result === "string") return result;
    if (result && Array.isArray(result.content)) {
      return result.content
        .map((b: any) => {
          if (!b || typeof b !== "object") return "";
          if (b.type === "text") return b.text || "";
          if (b.type === "image") return "[image]";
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

function truncate(text: string, max = 60000): string {
  if (text.length <= max) return text;
  return text.slice(0, max) + `\n… [${text.length - max} caracteres omitidos]`;
}

const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

function parsePromptImages(raw: any): Array<{ type: "image"; data: string; mimeType: string }> {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error("Invalid image attachments");
  if (raw.length > 8) throw new Error("Too many images (maximum 8)");
  return raw.map((item: any) => {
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

async function handleCommand(msg: any) {
  const id = String(msg.id || "");
  const command = msg.command || {};
  const ctx = activeCtx;
  if (!ctx) return cmdResult(id, false, "Session ended");
  try {
    switch (command.name) {
      case "ping":
        cmdResult(id, true);
        break;
      case "prompt": {
        const text = typeof command.text === "string" ? command.text : "";
        let images: Array<{ type: "image"; data: string; mimeType: string }> = [];
        try {
          images = parsePromptImages(command.images);
        } catch (err) {
          cmdResult(id, false, (err as Error).message || String(err));
          break;
        }
        if (!text.trim() && images.length === 0) {
          cmdResult(id, false, "Empty message");
          break;
        }
        if (!sendUserMessageFn) {
          cmdResult(id, false, "Extension unavailable");
          break;
        }
        const busy = !ctx.isIdle();
        const options: any = { expandPromptTemplates: true };
        if (busy) options.deliverAs = command.behavior === "followUp" ? "followUp" : "steer";
        const content = images.length > 0 ? [{ type: "text", text }, ...images] : text;
        sendUserMessageFn(content, options);
        cmdResult(id, true);
        break;
      }
      case "abort": {
        ctx.abort();
        cmdResult(id, true);
        break;
      }
      case "compact": {
        const options: any = {};
        if (typeof command.instructions === "string" && command.instructions.trim()) {
          options.customInstructions = command.instructions.trim();
        }
        ctx.compact(options);
        cmdResult(id, true);
        break;
      }
      case "list_commands": {
        const commands = (piApi?.getCommands?.() || []).map((c: any) => ({
          name: c.name,
          description: c.description,
          source: c.source,
        }));
        cmdResult(id, true, undefined, { commands });
        break;
      }
      case "list_models": {
        const available = ctx.modelRegistry?.getAvailable?.() || [];
        const models = available.map((m: any) => ({
          provider: m.provider,
          id: m.id,
          name: m.name || m.id,
          reasoning: Boolean(m.reasoning),
        }));
        cmdResult(id, true, undefined, { models });
        break;
      }
      case "set_model": {
        const provider = typeof command.provider === "string" ? command.provider : "";
        const modelId = typeof command.id === "string" ? command.id : "";
        const available = ctx.modelRegistry?.getAvailable?.() || [];
        const model = available.find((m: any) => m.provider === provider && m.id === modelId);
        if (!model) {
          cmdResult(id, false, "Model not available in this session");
          break;
        }
        const ok = await piApi?.setModel(model);
        if (!ok) {
          cmdResult(id, false, "No authentication for this model");
          break;
        }
        const patch = { model: { provider, id: modelId, name: model.name || modelId } };
        sendState(patch);
        sendEvent({ type: "model_select", ...patch });
        cmdResult(id, true);
        break;
      }
      case "set_name": {
        const name = typeof command.sessionName === "string" ? command.sessionName.trim() : "";
        if (!name) {
          cmdResult(id, false, "Provide a session name");
          break;
        }
        piApi?.setSessionName(name);
        sendState({ name });
        sendEvent({ type: "session_info_changed", name });
        cmdResult(id, true);
        break;
      }
      case "set_thinking_level": {
        const level = typeof command.level === "string" ? command.level.toLowerCase() : "";
        if (!level) {
          cmdResult(id, false, "Provide a thinking level");
          break;
        }
        piApi?.setThinkingLevel(level as any);
        const current = piApi?.getThinkingLevel?.() || level;
        sendState({ thinkingLevel: current });
        sendEvent({ type: "thinking_level_select", level: current });
        cmdResult(id, true, undefined, { level: current });
        break;
      }
      default:
        cmdResult(id, false, `Unknown command: ${command.name}`);
    }
  } catch (err) {
    cmdResult(id, false, (err as Error).message || String(err));
  }
}

function pairingLines(state: HubState): string[] {
  const code = state.pairCode || state.token.slice(0, 6).toUpperCase();
  const urls = state.lanUrls && state.lanUrls.length ? state.lanUrls : localLanUrls(state.port);
  const pairUrls = urls.length
    ? urls.slice(0, 3).map((u) => `${u}/#pair=${code}`)
    : [`http://127.0.0.1:${state.port}/#pair=${code}`];
  const qr = renderTerminalQr(pairUrls[0]);
  return [
    ...(qr ? [qr, ""] : []),
    ...pairUrls,
    "",
    `Pairing code: ${code}`,
    `Android app (optional): ${ANDROID_APP_URL}`,
  ];
}

async function startServerForCommand(ctx: ExtensionContext, heading: string): Promise<void> {
  activeCtx = ctx;
  if (!activeInfo) activeInfo = buildInfo(ctx);
  const state = await ensureHub(true);
  hubPort = state.port;
  hubToken = state.token;
  if (!ws || ws.readyState !== 1) {
    disconnect();
    await connectBridge();
  }
  const pid = state.pid || (await fetchHealth(state.port))?.pid;
  ctx.ui.notify(
    [
      heading,
      `Detached hub on port ${state.port}${pid ? ` (pid ${pid})` : ""} — you can close pi and it keeps running.`,
      "",
      ...pairingLines(state),
    ].join("\n"),
    "info",
  );
}

export default function (pi: ExtensionAPI) {
  // The hub spawns its own pi processes in RPC mode and speaks the RPC protocol
  // directly; don't double-attach those managed sessions.
  if (process.env.PI_MOBILE_MANAGED === "1") return;

  // pi.sendUserMessage is invoked from the WS callback (outside a pi event handler),
  // so keep references to the API here.
  piApi = pi;
  sendUserMessageFn = (content, options) => pi.sendUserMessage(content, options);

  pi.registerCommand("mobile", {
    description: "Show the link and code to open the session on your phone (Pi Mobile)",
    handler: async (_args, ctx) => {
      try {
        await startServerForCommand(ctx, "📱 Pi Mobile — scan the QR or open the URL on your phone (same Wi-Fi):");
      } catch (err) {
        ctx.ui.notify(`Pi Mobile: ${(err as Error).message}`, "error");
      }
    },
  });

  pi.registerCommand("mobile-server", {
    description: "Start, stop or check the detached Pi Mobile server: /mobile-server start|stop|status",
    handler: async (args, ctx) => {
      const action = String(args || "").trim().toLowerCase();
      try {
        if (action === "start") {
          await startServerForCommand(ctx, "🚀 Pi Mobile server started detached.");
          return;
        }
        if (action === "stop") {
          const result = await stopHub();
          if (!result.ok) {
            ctx.ui.notify(`Pi Mobile: could not stop the server: ${result.error || "unknown error"}`, "error");
            return;
          }
          if (result.alreadyStopped) {
            ctx.ui.notify("Pi Mobile server is already stopped.", "info");
            return;
          }
          ctx.ui.notify(
            `🛑 Pi Mobile server stopped (pid ${result.pid}).\nIt stays stopped — use /mobile-server start or /mobile to start it again, or pi-mobile start in a terminal.`,
            "info",
          );
          return;
        }
        if (action === "status") {
          const hub = await findHub();
          if (!hub) {
            ctx.ui.notify("Pi Mobile server is stopped. Use /mobile-server start or /mobile to start it.", "info");
            return;
          }
          const state = hub.state || readState();
          const code = state?.pairCode || state?.token?.slice(0, 6).toUpperCase() || "";
          const version = hub.info?.version || state?.version || "?";
          const pid = hub.info?.pid || state?.pid || "?";
          const lines = [
            `Pi Mobile server v${version} running on port ${hub.port} (pid ${pid}).`,
            `Sessions attached: ${hub.info?.sessions ?? 0}`,
            ...(code ? [`Pairing code: ${code}`] : []),
          ];
          ctx.ui.notify(lines.join("\n"), "info");
          return;
        }
        ctx.ui.notify(
          [
            "Usage: /mobile-server start | stop | status",
            "  start   Start the hub detached (prints URL, pairing code and QR)",
            "  stop    Stop the hub and keep it stopped (no respawn)",
            "  status  Show port, PID, sessions and pairing code",
          ].join("\n"),
          "info",
        );
      } catch (err) {
        ctx.ui.notify(`Pi Mobile: ${(err as Error).message}`, "error");
      }
    },
  });

  pi.on("session_start", async (_event, ctx) => {
    // Print (-p) and JSON modes have no interactive session to bridge.
    if (!ctx.hasUI) return;
    activeCtx = ctx;
    activeInfo = buildInfo(ctx);
    shuttingDown = false;
    warnedHub = false;
    void connectBridge();
  });

  pi.on("session_shutdown", async (_event, _ctx) => {
    shuttingDown = true;
    try {
      activeCtx?.ui.setStatus("pi-mobile", undefined);
    } catch {
      /* ignore */
    }
    disconnect();
    activeInfo = null;
    activeCtx = null;
  });

  // --- status / metadata events -------------------------------------------

  pi.on("session_info_changed", async (event) => {
    if (!activeInfo) return;
    sendState({ name: event.name || undefined });
    sendEvent({ type: "session_info_changed", name: event.name || undefined });
  });

  pi.on("model_select", async (event) => {
    const model = event.model;
    const patch = model
      ? { model: { provider: model.provider, id: model.id, name: (model as any).name || model.id } }
      : {};
    sendState(patch);
    sendEvent({ type: "model_select", ...patch });
  });

  pi.on("thinking_level_select", async (event) => {
    sendState({ thinkingLevel: event.level });
    sendEvent({ type: "thinking_level_select", level: event.level, previousLevel: event.previousLevel });
  });

  pi.on("agent_start", async () => {
    sendState({ busy: true });
    sendEvent({ type: "agent_start" });
  });

  pi.on("agent_end", async (event: any) => {
    sendEvent({ type: "agent_end", willRetry: Boolean(event?.willRetry) });
  });

  pi.on("agent_settled", async (event) => {
    sendState({ busy: false });
    sendEvent({ type: "agent_settled", aborted: Boolean(event?.aborted) });
  });

  pi.on("ui_prompt_start", async (event) => {
    sendEvent({ type: "ui_prompt_start", kind: event.kind, title: event.title });
  });

  pi.on("ui_prompt_end", async (event) => {
    sendEvent({ type: "ui_prompt_end", kind: event.kind, title: event.title });
  });

  pi.on("session_compact", async (event) => {
    sendEvent({ type: "session_compact", reason: (event as any).reason });
  });

  pi.on("session_compact_failed", async (event) => {
    sendEvent({
      type: "session_compact_failed",
      reason: (event as any).reason,
      errorMessage: (event as any).errorMessage,
    });
  });

  // --- message lifecycle ---------------------------------------------------

  pi.on("message_start", async (event) => {
    sendEvent({ type: "message_start", message: event.message });
  });

  pi.on("message_update", async (event) => {
    const ame: any = event.assistantMessageEvent;
    if (!ame) return;
    const payload: any = { type: "message_update", assistantMessageEvent: { type: ame.type, contentIndex: ame.contentIndex } };
    if (typeof ame.delta === "string") payload.assistantMessageEvent.delta = ame.delta;
    if (typeof ame.content === "string") payload.assistantMessageEvent.content = ame.content;
    if (ame.toolCall) payload.assistantMessageEvent.toolCall = ame.toolCall;
    if (ame.type?.endsWith("_start")) {
      const block = ame.partial?.content?.[ame.contentIndex];
      if (block) payload.assistantMessageEvent.block = block;
    }
    sendEvent(payload);
  });

  pi.on("message_end", async (event) => {
    sendEvent({ type: "message_end", message: event.message });
  });

  // --- tool lifecycle ------------------------------------------------------

  pi.on("tool_execution_start", async (event) => {
    sendEvent({
      type: "tool_execution_start",
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      args: event.args,
    });
  });

  pi.on("tool_execution_update", async (event) => {
    sendEvent({
      type: "tool_execution_update",
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      output: truncate(compactToolText(event.partialResult)),
    });
  });

  pi.on("tool_execution_end", async (event) => {
    sendEvent({
      type: "tool_execution_end",
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      isError: Boolean(event.isError),
      durationMs: event.durationMs,
      output: truncate(compactToolText(event.result)),
    });
  });
}
