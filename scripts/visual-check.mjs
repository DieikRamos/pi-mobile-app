#!/usr/bin/env node
/**
 * Visual + functional check for Pi Mobile.
 *
 * Runs a real hub on a test port with simulated pi sessions, drives the app in a
 * mobile Chrome viewport with Playwright, exercises pairing → sessions → chat →
 * drawer → sending a prompt with live streaming, asserts the visible result and
 * saves deterministic screenshots to docs/screens/.
 *
 *   node scripts/visual-check.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.VISUAL_PORT || 8799);
const STATE_DIR = path.join(ROOT, ".tmp", "visual-state");
const SHOTS = path.join(ROOT, "docs", "screens");
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.rmSync(STATE_DIR, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

// Deterministic "saved sessions" store for the hub (project folder fixtures).
const VISUAL_SESSIONS = path.join(ROOT, ".tmp", "visual-sessions");
const DEMO_CWD = "/tmp/pi-mobile-demo/projects/pi-mobile-app";
fs.rmSync(VISUAL_SESSIONS, { recursive: true, force: true });
fs.rmSync("/tmp/pi-mobile-demo", { recursive: true, force: true });
fs.mkdirSync(path.join(DEMO_CWD, "src"), { recursive: true });
fs.writeFileSync(path.join(DEMO_CWD, "README.md"), "# demo project\n");
fs.writeFileSync(path.join(DEMO_CWD, "src", "auth.ts"), "export const auth = true;\n");
// Make the demo project a real git repository with a working-tree change so
// the Git changes sheet reads a genuine diff from the hub.
const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: "1" };
execFileSync("git", ["init", "-q", "-b", "main"], { cwd: DEMO_CWD, env: gitEnv });
execFileSync("git", ["config", "user.email", "demo@example.com"], { cwd: DEMO_CWD, env: gitEnv });
execFileSync("git", ["config", "user.name", "Pi Mobile Demo"], { cwd: DEMO_CWD, env: gitEnv });
execFileSync("git", ["add", "-A"], { cwd: DEMO_CWD, env: gitEnv });
execFileSync("git", ["commit", "-q", "-m", "Initial demo project"], { cwd: DEMO_CWD, env: gitEnv });
fs.writeFileSync(
  path.join(DEMO_CWD, "src", "auth.ts"),
  "export const auth = true;\nexport const verify = (exp: number) => exp > Date.now();\n",
);
fs.writeFileSync(path.join(DEMO_CWD, "src", "session.ts"), "export type Session = { id: string };\n");
const savedDir = path.join(VISUAL_SESSIONS, "--tmp-pi-mobile-demo-projects-pi-mobile-app--");
fs.mkdirSync(savedDir, { recursive: true });
const savedFile = path.join(savedDir, "2026-12-17T01-00-00-000Z_saved-demo-1.jsonl");
fs.writeFileSync(
  savedFile,
  [
    JSON.stringify({ type: "session", version: 3, id: "saved-demo-1", timestamp: "2026-12-17T01:00:00.000Z", cwd: DEMO_CWD }),
    JSON.stringify({
      type: "message",
      id: "saved_m1",
      parentId: null,
      timestamp: "2026-12-17T01:00:02.000Z",
      message: { role: "user", content: "Add a JSON export button to the sessions screen.", timestamp: Date.now() - 7200000 },
    }),
    JSON.stringify({
      type: "message",
      id: "saved_m2",
      parentId: "saved_m1",
      timestamp: "2026-12-17T01:00:05.000Z",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "I will create the button and wire it to the `/api/export` endpoint." }],
        api: "anthropic-messages",
        provider: "anthropic",
        model: "claude-sonnet-4-5",
        usage: { input: 900, output: 40, cacheRead: 0, cacheWrite: 0, totalTokens: 940, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        stopReason: "stop",
        timestamp: Date.now() - 7000000,
      },
    }),
    JSON.stringify({ type: "session_info", id: "saved_m3", parentId: "saved_m2", timestamp: "2026-12-17T01:00:06.000Z", name: "export json" }),
  ].join("\n") + "\n",
);

const hub = spawn(process.execPath, [path.join(ROOT, "hub", "hub.mjs")], {
  env: {
    ...process.env,
    PI_MOBILE_PORT: String(PORT),
    PI_MOBILE_STATE_DIR: STATE_DIR,
    PI_CODING_AGENT_SESSION_DIR: VISUAL_SESSIONS,
    // Isolated home so recent-project suggestions stay deterministic and no
    // personal folders leak into generated screenshots.
    HOME: path.join(ROOT, ".tmp", "visual-home"),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
hub.stderr.on("data", (d) => process.stderr.write(`[hub] ${d}`));

async function waitForHub() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/health`);
      const data = await res.json();
      if (data.service === "pi-mobile-hub") return;
    } catch {
      /* retry */
    }
    await sleep(100);
  }
  throw new Error("hub did not start");
}

await waitForHub();
const state = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "state.json"), "utf8"));
const TOKEN = state.token;
const PAIR = state.pairCode;

// ---------------------------------------------------------------------------
// Simulated pi sessions (extension protocol)
// ---------------------------------------------------------------------------

const now = Date.now();
const DEMO_IMG_B64 = fs.readFileSync(path.join(ROOT, "web", "public", "icons", "icon-192.png")).toString("base64");
const baseMessages = [
  {
    role: "user",
    content: "Refactor the auth middleware and add tests for expired tokens.",
    timestamp: now - 190000,
  },
  {
    role: "assistant",
    content: [
      { type: "thinking", thinking: "I need to see how the middleware handles tokens today. I will run the auth suite first to get a baseline." },
      { type: "text", text: "I will start by running the auth tests to get a baseline." },
      { type: "toolCall", id: "call_demo_1", name: "bash", arguments: { command: "npm test -- auth" } },
      { type: "toolCall", id: "call_demo_1b", name: "read", arguments: { path: "package.json", limit: 40 } },
    ],
    stopReason: "toolUse",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 1200, output: 120, totalTokens: 1320 },
    timestamp: now - 180000,
  },
  {
    role: "toolResult",
    toolCallId: "call_demo_1",
    toolName: "bash",
    content: [{ type: "text", text: "PASS src/auth.test.ts\n  ✓ accepts valid token (3 ms)\n  ✓ rejects expired token (1 ms)\n\nTest Suites: 1 passed, 1 total\nTests: 2 passed, 2 total\nTime: 1.42 s" }],
    isError: false,
    timestamp: now - 178000,
  },
  {
    role: "toolResult",
    toolCallId: "call_demo_1b",
    toolName: "read",
    content: [{ type: "text", text: "{\n  \"name\": \"pi-mobile-app\",\n  \"version\": \"0.11.3\",\n  \"scripts\": {\n    \"test:visual\": \"node scripts/visual-check.mjs\"\n  }\n}" }],
    isError: false,
    timestamp: now - 178500,
  },
  {
    role: "assistant",
    content: [
      { type: "text", text: "The baseline is green. I opened `src/auth.ts` and found the problem: `verify` does not check `exp` when the token has no `audience`.\n\nI will add explicit expiration validation and tests for expired tokens." },
      { type: "toolCall", id: "call_demo_2", name: "read", arguments: { path: "src/auth.ts", limit: 80 } },
    ],
    stopReason: "toolUse",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 1500, output: 90, totalTokens: 1590 },
    timestamp: now - 170000,
  },
  {
    role: "toolResult",
    toolCallId: "call_demo_2",
    toolName: "read",
    content: [{ type: "text", text: "1  import jwt from \"jsonwebtoken\";\n2  \n3  export function verifyToken(token: string) {\n4    const payload = jwt.verify(token, SECRET);\n5    if (!payload.aud) return payload; // bug: ignores exp\n6    return payload;\n7  }" }],
    isError: false,
    timestamp: now - 169000,
  },
  {
    role: "assistant",
    content: [
      {
        type: "text",
        text: "## What I changed\n\n- **`src/auth.ts`** — now rejects expired tokens before any other check.\n- **`src/auth.test.ts`** — two new cases: expired token and token with no `audience`.\n\n```ts\nexport function verifyToken(token: string) {\n  const payload = jwt.verify(token, SECRET);\n  if (typeof payload.exp === \"number\" && payload.exp * 1000 < Date.now()) {\n    throw new TokenExpiredError(\"expired token\");\n  }\n  return payload;\n}\n```\n\nAll **4 tests** passed. Do you want me to add a refresh token test too?",
      },
    ],
    stopReason: "stop",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 2100, output: 210, totalTokens: 2310 },
    timestamp: now - 160000,
  },
  {
    role: "user",
    content: [
      { type: "text", text: "Look at this screenshot and send me the pi docs." },
      { type: "image", data: DEMO_IMG_B64, mimeType: "image/png" },
    ],
    timestamp: now - 150000,
  },
  {
    role: "assistant",
    content: [
      { type: "thinking", thinking: "The user sent a screenshot; context at https://pi.dev/thinking — I will check the file and reply with the link." },
      { type: "text", text: "Got the screenshot. The official docs are at [pi.dev/docs](https://pi.dev/docs)." },
      { type: "toolCall", id: "call_demo_img", name: "read", arguments: { path: "docs/screens/03-chat.png" } },
    ],
    stopReason: "toolUse",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 1800, output: 70, totalTokens: 1870 },
    timestamp: now - 149000,
  },
  {
    role: "toolResult",
    toolCallId: "call_demo_img",
    toolName: "read",
    content: [
      { type: "text", text: "image read: chat screen capture" },
      { type: "image", data: DEMO_IMG_B64, mimeType: "image/png" },
    ],
    isError: false,
    timestamp: now - 148000,
  },
  {
    role: "assistant",
    content: [{ type: "text", text: "Screenshot loaded. Let me know if you have any questions." }],
    stopReason: "stop",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 1900, output: 30, totalTokens: 1930 },
    timestamp: now - 147000,
  },
];

const demoSummary = {
  id: "sess-demo-1",
  name: "refactor auth",
  cwd: DEMO_CWD,
  model: { provider: "anthropic", id: "claude-sonnet-4-5", name: "Claude Sonnet 4.5" },
  thinkingLevel: "high",
  busy: false,
  startedAt: now - 200000,
  hostname: "pi-desktop",
  pid: 4242,
};

const secondSummary = {
  id: "sess-demo-2",
  name: "api-keys",
  cwd: "/tmp/pi-mobile-demo/projects/api-gateway",
  model: { provider: "opencode-go", id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
  thinkingLevel: "low",
  busy: true,
  startedAt: now - 60000,
  hostname: "pi-desktop",
  pid: 4343,
};

function connectExt() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ext?token=${TOKEN}`);
    ws.onopen = () => resolve(ws);
    ws.onerror = (e) => reject(new Error("ext ws error"));
  });
}

const sent = (ws, payload) => ws.send(JSON.stringify(payload));

const extMain = await connectExt();
sent(extMain, { type: "attach", session: demoSummary, messages: baseMessages });

const extSecond = await connectExt();
sent(extSecond, {
  type: "attach",
  session: secondSummary,
  messages: [
    { role: "user", content: "List the endpoints still using the legacy key.", timestamp: now - 30000 },
  ],
});

let receivedPrompt = null;
let abortReceived = false;
let activeAbortable = null;
let dialogResponse = null;
let nameSetTo = null;
let modelSetTo = null;
let compactReceived = false;
const receivedCmds = [];

const dialogSummary = {
  id: "sess-demo-3",
  name: "deploy",
  cwd: "/tmp/pi-mobile-demo/projects/my-app",
  model: { provider: "anthropic", id: "claude-sonnet-4-5", name: "Claude Sonnet 4.5" },
  thinkingLevel: "low",
  busy: true,
  startedAt: now - 5000,
  hostname: "pi-desktop",
  pid: 4444,
  uiPrompt: {
    kind: "confirm",
    title: "Allow production deploy?",
    message: "The agent wants to run npm run deploy and publish the new version now.",
    requestId: "dlg-confirm-1",
  },
};
const dialogMessages = [
  { role: "user", content: "Deploy the new version to production.", timestamp: now - 9000 },
  {
    role: "assistant",
    content: [
      { type: "text", text: "Preparing the production deploy. I need your confirmation before publishing." },
      { type: "toolCall", id: "call_deploy_1", name: "bash", arguments: { command: "npm run deploy" } },
    ],
    stopReason: "toolUse",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 900, output: 40, totalTokens: 940 },
    timestamp: now - 8000,
  },
];
const extDialog = await connectExt();
sent(extDialog, {
  type: "attach",
  session: dialogSummary,
  messages: dialogMessages,
});
extDialog.onmessage = (event) => {
  if (typeof event.data !== "string") return;
  let msg;
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }
  if (msg.type === "dialog_response") dialogResponse = msg.response;
};

extMain.onmessage = async (event) => {
  if (typeof event.data !== "string") return;
  let msg;
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }
  if (msg.type !== "cmd") return;
  const cmd = msg.command || {};
  receivedCmds.push(cmd.name);
  if (cmd.name === "prompt") {
    receivedPrompt = cmd.text;
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
    if (cmd.text.includes("resumo longo")) void streamLongPrompt();
    else void streamPrompt(cmd.text);
  } else if (cmd.name === "abort") {
    abortReceived = true;
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
    if (activeAbortable) activeAbortable.aborted = true;
  } else if (cmd.name === "list_commands") {
    sent(extMain, {
      type: "cmd_result",
      id: msg.id,
      ok: true,
      data: {
        commands: [
          { name: "review", description: "Review the changes", source: "extension" },
          { name: "handoff", description: "Hand off context to another session", source: "extension" },
        ],
      },
    });
  } else if (cmd.name === "list_models") {
    sent(extMain, {
      type: "cmd_result",
      id: msg.id,
      ok: true,
      data: {
        models: [
          { provider: "anthropic", id: "claude-sonnet-4-5", name: "Claude Sonnet 4.5", reasoning: true },
          { provider: "opencode-go", id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", reasoning: false },
        ],
      },
    });
  } else if (cmd.name === "set_model") {
    modelSetTo = `${cmd.provider}/${cmd.id}`;
    const patch = { model: { provider: cmd.provider, id: cmd.id, name: cmd.modelName || cmd.id } };
    sent(extMain, { type: "state", state: patch });
    sent(extMain, { type: "event", event: { type: "model_select", ...patch } });
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
  } else if (cmd.name === "set_name") {
    nameSetTo = cmd.sessionName;
    sent(extMain, { type: "state", state: { name: cmd.sessionName } });
    sent(extMain, { type: "event", event: { type: "session_info_changed", name: cmd.sessionName } });
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
  } else if (cmd.name === "set_thinking_level") {
    sent(extMain, { type: "state", state: { thinkingLevel: cmd.level } });
    sent(extMain, { type: "event", event: { type: "thinking_level_select", level: cmd.level } });
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
  } else if (cmd.name === "compact") {
    compactReceived = true;
    sent(extMain, { type: "cmd_result", id: msg.id, ok: true });
  }
};

async function streamLongPrompt() {
  const t0 = Date.now();
  const abortable = { aborted: false };
  activeAbortable = abortable;
  sent(extMain, { type: "agent_start" });
  sent(extMain, { type: "state", state: { busy: true } });
  sent(extMain, { type: "event", event: { type: "message_start", message: { role: "user", content: "Write a long summary of what changed", timestamp: t0 } } });
  sent(extMain, { type: "event", event: { type: "message_end", message: { role: "user", content: "Write a long summary of what changed", timestamp: t0 } } });
  const ts = t0 + 5;
  sent(extMain, { type: "event", event: { type: "message_start", message: { role: "assistant", content: [], stopReason: "pending", timestamp: ts, provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 0, output: 0, totalTokens: 0 } } } });
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_start", contentIndex: 0, block: { type: "text", text: "" } } } });
  let text = "";
  const chunks = ["The middleware ", "auth ", "was refactored ", "to validate ", "`exp` ", "explicitly ", "before any ", "other check. ", "I also added ", "tests for ", "expired tokens ", "and tokens ", "without audience. ", "The suite ", "now has ", "four cases ", "and all ", "pass."];
  for (const chunk of chunks) {
    if (abortable.aborted) break;
    text += chunk;
    sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: chunk } } });
    await sleep(160);
  }
  if (abortable.aborted) {
    sent(extMain, { type: "event", event: { type: "message_end", message: { role: "assistant", content: [{ type: "text", text }], stopReason: "aborted", timestamp: ts, provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 0, output: 0, totalTokens: 0 } } } });
    sent(extMain, { type: "event", event: { type: "agent_settled", aborted: true } });
    sent(extMain, { type: "state", state: { busy: false } });
  } else {
    sent(extMain, { type: "event", event: { type: "message_end", message: { role: "assistant", content: [{ type: "text", text }], stopReason: "stop", timestamp: ts, provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 0, output: 0, totalTokens: 0 } } } });
    sent(extMain, { type: "event", event: { type: "agent_settled", aborted: false } });
    sent(extMain, { type: "state", state: { busy: false } });
  }
  activeAbortable = null;
}

async function streamPrompt(text) {
  const t0 = Date.now();
  sent(extMain, { type: "agent_start" });
  sent(extMain, { type: "state", state: { busy: true } });
  sent(extMain, { type: "event", event: { type: "message_start", message: { role: "user", content: text, timestamp: t0 } } });
  sent(extMain, { type: "event", event: { type: "message_end", message: { role: "user", content: text, timestamp: t0 } } });

  const ts = t0 + 5;
  const pending = {
    role: "assistant",
    content: [],
    stopReason: "pending",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    usage: { input: 0, output: 0, totalTokens: 0 },
    timestamp: ts,
  };
  sent(extMain, { type: "event", event: { type: "message_start", message: pending } });

  // thinking
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "thinking_start", contentIndex: 0, block: { type: "thinking", thinking: "" } } } });
  for (const chunk of ["I will run ", "the auth ", "tests ", "and check ", "the output."]) {
    sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "thinking_delta", contentIndex: 0, delta: chunk } } });
    await sleep(45);
  }
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "thinking_end", contentIndex: 0, content: "I will run the auth tests and check the output." } } });

  // text
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_start", contentIndex: 1, block: { type: "text", text: "" } } } });
  for (const chunk of ["Running ", "the auth ", "test suite ", "again…"]) {
    sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: chunk } } });
    await sleep(60);
  }
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_end", contentIndex: 1, content: "Running the auth test suite again…" } } });

  // tool call streaming
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "toolcall_start", contentIndex: 2, block: { type: "toolCall", id: "call_live_1", name: "bash", arguments: {} } } } });
  const argsJson = JSON.stringify({ command: "npm test -- auth" });
  for (let i = 0; i < argsJson.length; i += 12) {
    sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "toolcall_delta", contentIndex: 2, delta: argsJson.slice(i, i + 12) } } });
    await sleep(12);
  }
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "toolcall_end", contentIndex: 2, toolCall: { type: "toolCall", id: "call_live_1", name: "bash", arguments: { command: "npm test -- auth" } } } } });

  sent(extMain, {
    type: "event",
    event: {
      type: "message_end",
      message: {
        ...pending,
        stopReason: "toolUse",
        content: [
          { type: "thinking", thinking: "I will run the auth tests and check the output." },
          { type: "text", text: "Running the auth test suite again…" },
          { type: "toolCall", id: "call_live_1", name: "bash", arguments: { command: "npm test -- auth" } },
        ],
      },
    },
  });

  // tool execution (live)
  sent(extMain, { type: "event", event: { type: "tool_execution_start", toolCallId: "call_live_1", toolName: "bash", args: { command: "npm test -- auth" } } });
  sent(extMain, { type: "event", event: { type: "tool_execution_update", toolCallId: "call_live_1", toolName: "bash", output: "RUNS  src/auth.test.ts\n" } });
  await sleep(600);
  sent(extMain, { type: "event", event: { type: "tool_execution_update", toolCallId: "call_live_1", toolName: "bash", output: "PASS  src/auth.test.ts\n  ✓ accepts valid token\n  ✓ rejects expired token\n" } });
  await sleep(700);
  const toolOutput = "PASS  src/auth.test.ts\n  ✓ accepts valid token\n  ✓ rejects expired token\n  ✓ rejects token without audience\n\nTests: 4 passed, 4 total\nTime: 1.62 s";
  sent(extMain, { type: "event", event: { type: "tool_execution_end", toolCallId: "call_live_1", toolName: "bash", isError: false, durationMs: 1820, output: toolOutput } });
  sent(extMain, { type: "event", event: { type: "message_start", message: { role: "toolResult", toolCallId: "call_live_1", toolName: "bash", content: [{ type: "text", text: toolOutput }], isError: false, timestamp: ts + 1800 } } });
  sent(extMain, { type: "event", event: { type: "message_end", message: { role: "toolResult", toolCallId: "call_live_1", toolName: "bash", content: [{ type: "text", text: toolOutput }], isError: false, timestamp: ts + 1800 } } });

  // final assistant response
  const ts2 = ts + 2000;
  sent(extMain, { type: "event", event: { type: "message_start", message: { role: "assistant", content: [], stopReason: "pending", timestamp: ts2, provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 0, output: 0, totalTokens: 0 } } } });
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_start", contentIndex: 0, block: { type: "text", text: "" } } } });
  const finalChunks = ["All ", "**4 tests** ", "passed ", "again: ", "the middleware ", "rejects an ", "expired token ", "and a token ", "with no `audience`. ", "\n\nWant ", "me to ", "add ", "a refresh token ", "test?"];
  let finalText = "";
  for (const chunk of finalChunks) {
    finalText += chunk;
    sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: chunk } } });
    await sleep(55);
  }
  sent(extMain, { type: "event", event: { type: "message_update", assistantMessageEvent: { type: "text_end", contentIndex: 0, content: finalText } } });
  sent(extMain, { type: "event", event: { type: "message_end", message: { role: "assistant", content: [{ type: "text", text: finalText }], stopReason: "stop", provider: "anthropic", model: "claude-sonnet-4-5", usage: { input: 2000, output: 60, totalTokens: 2060 }, timestamp: ts2 } } });
  sent(extMain, { type: "event", event: { type: "agent_settled", aborted: false } });
}

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------

const executablePath = process.env.CHROME_PATH || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({ executablePath, args: executablePath ? ["--no-sandbox"] : [] });
const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "en-US",
  colorScheme: "dark",
});
const page = await context.newPage();
await page.addInitScript(() => {
  window.__openedLinks = [];
  window.open = (url, target, features) => {
    window.__openedLinks.push({ url: String(url || ""), target: String(target || ""), features: String(features || "") });
    return null;
  };
});
const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

const shot = async (name) => {
  await page.screenshot({ path: path.join(SHOTS, name) });
  console.log("📸", name);
};

const results = [];
const check = (name, ok) => {
  results.push({ name, ok });
  console.log(`${ok ? "✅" : "❌"} ${name}`);
  if (!ok) throw new Error(`check failed: ${name}`);
};

// 1. Pairing screen (fresh, no credentials)
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForSelector(".pairing-card");
await sleep(550);
await shot("01-pairing.png");
check("pairing screen shown without credentials", await page.locator(".pairing-title").innerText() === "Pi Mobile");
const apkRedirect = await fetch(`${BASE}/pi-mobile.apk`, { redirect: "manual" });
check(
  "hub redirects APK requests to GitHub Releases",
  apkRedirect.status === 302 &&
    (apkRedirect.headers.get("location") || "").includes("github.com/offclocklabs/pi-mobile-app/releases/latest/download/Pi-Mobile-debug.apk"),
  JSON.stringify({ status: apkRedirect.status, location: apkRedirect.headers.get("location") }),
);
const pairingDownloadHref = await page.locator(".pairing-card .apk-link").getAttribute("href");
check(
  "pairing download link points to GitHub Releases",
  Boolean(pairingDownloadHref && pairingDownloadHref.startsWith("https://github.com/offclocklabs/pi-mobile-app/releases")),
  JSON.stringify(pairingDownloadHref),
);

// 1b. QR scanner: decode a pairing QR image and connect automatically.
await page.locator(".pairing-card .code-input").fill(PAIR);
await sleep(180);
const pairingQrSvg = await page.evaluate(() => document.querySelector(".pairing-qr-card .qr-code")?.outerHTML || "");
if (!pairingQrSvg) throw new Error("pairing QR SVG missing");
const qrPage = await context.newPage();
await qrPage.setViewportSize({ width: 320, height: 320 });
await qrPage.setContent(
  `<!doctype html><html><body style="margin:0;background:#fff;display:grid;place-items:center;height:100vh"><style>svg{width:300px;height:300px;display:block}</style>${pairingQrSvg}</body></html>`,
);
const qrImagePath = path.join(ROOT, ".tmp", "pairing-qr-scan.png");
await qrPage.screenshot({ path: qrImagePath });
await qrPage.close();
await page.locator(".scan-qr-btn").click();
await page.waitForSelector(".qr-scanner-card");
check("pairing scan button opens the QR scanner", await page.locator(".qr-scanner-card").isVisible());
await page.locator(".qr-scanner-file-input").setInputFiles(qrImagePath);
await page.waitForSelector(".sessions-page", { timeout: 10000 });
await page.waitForSelector(".sessions-section:not(.saved-section) .session-card");
check("scanning a pairing QR image connects automatically", (await page.locator(".sessions-section:not(.saved-section) .session-card").count()) === 3);
await page.evaluate(() => localStorage.clear());

// 2. Deep-link pairing → sessions screen
await page.goto(`${BASE}/#pair=${PAIR}`, { waitUntil: "networkidle" });
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector(".sessions-page");
await page.waitForSelector(".sessions-section:not(.saved-section) .session-card");
await page.waitForSelector(".saved-card", { timeout: 5000 });
await sleep(350);
await shot("02-sessions.png");
check("pair link connects and lists 3 sessions", (await page.locator(".sessions-section:not(.saved-section) .session-card").count()) === 3);
check("saved sessions list shows the folder history", (await page.locator(".saved-card", { hasText: "export json" }).count()) === 1 && (await page.locator(".folder-head", { hasText: "pi-mobile-app" }).count()) === 1);
check("saved sessions list loads without errors", (await page.locator(".saved-section .pairing-error").count()) === 0);
await page.locator(".saved-section").scrollIntoViewIfNeeded();
await sleep(250);
await shot("20-saved-sessions.png");
await page.evaluate(() => window.scrollTo(0, 0));
check("waiting badge visible for dialog session", (await page.locator(".meta-badge.waiting").count()) >= 1);
check("running badge visible in session list", (await page.locator(".meta-badge.running").count()) >= 1);

// 2a. Pin/favorite live and saved sessions from the workspace list.
await page.locator(".saved-section .saved-card", { hasText: "export json" }).locator('button[aria-label="Pin session"]').click();
await page.waitForSelector(".group-pinned .saved-card", { timeout: 5000 });
check(
  "saved sessions can be pinned out of the folder history",
  (await page.locator(".group-pinned .saved-card", { hasText: "export json" }).count()) === 1 &&
    (await page.locator(".saved-section .saved-card").count()) === 0,
);
await page.locator('.group-pinned .saved-card button[aria-label="Unpin session"]').click();
await page.waitForSelector(".saved-section .saved-card", { timeout: 5000 });
await page.locator(".session-card", { hasText: "refactor auth" }).locator('button[aria-label="Pin session"]').click();
await page.waitForSelector(".group-pinned .session-card", { timeout: 5000 });
await sleep(350);
await shot("40-pinned-session.png");
check(
  "pinning a session moves it to the Pinned group with its active state",
  (await page.locator(".group-pinned .session-card", { hasText: "refactor auth" }).count()) === 1 &&
    (await page.locator(".group-pinned .session-pin-btn.active").getAttribute("aria-pressed")) === "true" &&
    (await page.locator(".sessions-section:not(.saved-section) .session-card").count()) === 3,
);

// 2b. Project filter narrows active and saved sessions to one project.
await page.locator('select[aria-label="Filter by project"]').selectOption({ label: "api-gateway" });
await sleep(300);
await shot("41-project-filter.png");
const filteredActive = await page.locator(".sessions-section:not(.saved-section) .session-card").allInnerTexts();
check(
  "project filter narrows active and saved sessions to one project",
  filteredActive.length === 1 &&
    filteredActive[0].includes("api-keys") &&
    (await page.locator(".saved-section .saved-state").innerText()).includes("No saved sessions in api-gateway"),
);
await page.locator('select[aria-label="Filter by project"]').selectOption("all");
await page.waitForSelector(".saved-card", { timeout: 5000 });
await sleep(180);

// 2c. Centralized approval inbox lists requests from other sessions.
const inboxTrigger = page.locator('.workspace-head-actions [aria-label^="Approval inbox"]');
check(
  "sessions header exposes the pending approval inbox count",
  (await inboxTrigger.getAttribute("aria-label")).includes("1 pending"),
);
await inboxTrigger.click();
await page.waitForSelector(".inbox-sheet", { timeout: 5000 });
await sleep(300);
await shot("42-approval-inbox.png");
const inboxText = await page.locator(".inbox-sheet").innerText();
check(
  "approval inbox aggregates pending requests across sessions",
  inboxText.includes("deploy") &&
    inboxText.includes("Allow production deploy?") &&
    (await page.locator(".inbox-sheet .inbox-item").count()) >= 1,
);
await page.locator('.inbox-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".inbox-sheet", { state: "detached" });

// 2d. Archive live and saved sessions without ending them, then restore them.
await page.locator(".saved-section .saved-card", { hasText: "export json" }).locator('button[aria-label="Archive session"]').click();
await page.waitForFunction(() => document.querySelectorAll(".saved-section .saved-card").length === 0, null, { timeout: 5000 });
await page.locator(".active-section .session-card", { hasText: "api-keys" }).locator('button[aria-label="Archive session"]').click();
await page.waitForFunction(
  () => !Array.from(document.querySelectorAll(".active-section .session-card")).some((el) => (el.textContent || "").includes("api-keys")),
  null,
  { timeout: 5000 },
);
await page.waitForFunction(
  () => document.querySelector(".archive-trigger")?.getAttribute("aria-label") === "Archived sessions, 2",
  null,
  { timeout: 5000 },
);
check(
  "archiving live and saved sessions hides them from the workspace",
  (await page.locator(".active-section .session-card", { hasText: "api-keys" }).count()) === 0 &&
    (await page.locator(".saved-section .saved-card", { hasText: "export json" }).count()) === 0 &&
    (await page.locator(".archive-trigger").getAttribute("aria-label")) === "Archived sessions, 2",
);
await page.locator(".archive-trigger").click();
await page.waitForSelector(".archived-sheet", { timeout: 5000 });
await page.waitForSelector(".archived-sheet .session-card", { timeout: 5000 });
await sleep(300);
await shot("47-archived-sessions.png");
const archivedText = await page.locator(".archived-sheet").innerText();
check(
  "archived sheet lists archived live and saved sessions with restore controls",
  archivedText.includes("api-keys") &&
    archivedText.includes("export json") &&
    (await page.locator('.archived-sheet button[aria-label="Restore session"]').count()) === 2,
);
await page.locator(".archived-sheet .session-card", { hasText: "api-keys" }).locator('button[aria-label="Restore session"]').click();
await page.waitForFunction(
  () => !Array.from(document.querySelectorAll(".archived-sheet .session-card")).some((el) => (el.textContent || "").includes("api-keys")),
  null,
  { timeout: 5000 },
);
await page.locator(".archived-sheet .saved-card", { hasText: "export json" }).locator('button[aria-label="Restore session"]').click();
await page.waitForSelector(".archived-sheet .archived-empty", { timeout: 5000 });
check(
  "restoring archived sessions brings them back to the workspace",
  (await page.locator(".archived-sheet .archived-empty").innerText()).includes("No archived sessions"),
);
await page.locator('.archived-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".archived-sheet", { state: "detached" });
await page.waitForSelector(".active-section .session-card");
check(
  "restored sessions return to the active and recent lists",
  (await page.locator(".active-section .session-card", { hasText: "api-keys" }).count()) === 1 &&
    (await page.locator(".saved-section .saved-card", { hasText: "export json" }).count()) === 1 &&
    (await page.locator(".archive-trigger").getAttribute("aria-label")) === "Archived sessions",
);

// 2e. Project visibility sheet chooses which project folders appear in the workspace.
await page.locator(".project-visibility-btn").click();
await page.waitForSelector(".projects-sheet", { timeout: 5000 });
await page.waitForSelector(".projects-sheet .project-visibility-row", { timeout: 5000 });
check("project visibility sheet lists every project folder", (await page.locator(".projects-sheet .project-visibility-row").count()) === 3);
await page.locator('.projects-sheet .project-visibility-row[aria-label="Hide api-gateway"]').click();
await page.waitForSelector('.projects-sheet .project-visibility-row[aria-label="Show api-gateway"]', { timeout: 5000 });
await sleep(300);
await shot("48-visible-projects.png");
const hiddenSheetText = await page.locator(".projects-sheet").innerText();
check(
  "hiding a project marks it Hidden in the visibility sheet",
  hiddenSheetText.includes("Hidden") &&
    hiddenSheetText.includes("1 hidden") &&
    (await page.locator('.projects-sheet .project-visibility-row[aria-label="Show api-gateway"]').getAttribute("aria-pressed")) === "false",
);
await page.locator('.projects-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".projects-sheet", { state: "detached" });
await page.waitForFunction(
  () => !Array.from(document.querySelectorAll(".active-section .session-card")).some((el) => (el.textContent || "").includes("api-keys")),
  null,
  { timeout: 5000 },
);
check(
  "hidden projects disappear from the workspace and project filter",
  (await page.locator(".active-section .session-card", { hasText: "api-keys" }).count()) === 0 &&
    (await page.locator('select[aria-label="Filter by project"] option').count()) === 3 &&
    (await page.locator(".project-visibility-btn").getAttribute("aria-label")) === "Choose visible projects, 1 hidden",
);
await page.locator(".project-visibility-btn").click();
await page.waitForSelector(".projects-sheet", { timeout: 5000 });
await page.locator(".projects-sheet .projects-sheet-foot .ghost-btn").click();
await page.waitForSelector('.projects-sheet .project-visibility-row[aria-label="Hide api-gateway"]', { timeout: 5000 });
await sleep(200);
await page.locator('.projects-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".projects-sheet", { state: "detached" });
await page.waitForSelector(".active-section .session-card");
check(
  "Show all projects restores hidden projects and filter options",
  (await page.locator(".active-section .session-card", { hasText: "api-keys" }).count()) === 1 &&
    (await page.locator('select[aria-label="Filter by project"] option').count()) === 4 &&
    (await page.locator(".project-visibility-btn").getAttribute("aria-label")) === "Choose visible projects",
);

// 3. Open the first session → chat snapshot
await page.locator(".session-card", { hasText: "refactor auth" }).click();
await page.waitForSelector(".chat-shell");
await page.waitForSelector(".msg-assistant");
await sleep(400);
await shot("03-chat.png");
check("chat shows session title and model", (await page.locator(".topbar-name").innerText()) === "refactor auth" && (await page.locator(".topbar-sub").innerText()).includes("Claude Sonnet 4.5"));
check("tool cards rendered from snapshot", (await page.locator(".tool").count()) >= 2);
check("markdown code block rendered", (await page.locator(".md .code-block").count()) >= 1);

// 3a. Consecutive tool calls share a connected, collapsible timeline group.
const toolGroup = page.locator(".tool-group.multi").first();
await toolGroup.scrollIntoViewIfNeeded();
await sleep(300);
await shot("39-tool-timeline.png");
check(
  "consecutive tool calls are grouped in a chronological timeline",
  (await toolGroup.locator(".tool").count()) === 2 &&
    (await toolGroup.locator(".tool-group-toggle").getAttribute("aria-expanded")) === "true" &&
    (await toolGroup.innerText()).includes("Collapse tool calls"),
);
await toolGroup.locator(".tool-group-toggle").click();
await sleep(220);
check(
  "completed tool group collapses and restores",
  (await toolGroup.locator(".tool").count()) === 0 &&
    (await toolGroup.locator(".tool-group-toggle").getAttribute("aria-expanded")) === "false" &&
    (await toolGroup.locator(".tool-group-toggle").innerText()).includes("Show 2 tool calls"),
);
await toolGroup.locator(".tool-group-toggle").click();
await page.waitForSelector(".tool-group.multi .tool");
await sleep(150);

// 3b. Mobile session details sheet exposes real session metadata.
await page.locator('button[aria-label="Session details"]').click();
await page.waitForSelector(".details-sheet", { timeout: 5000 });
await sleep(300);
await shot("38-mobile-details.png");
const detailsSheetText = (await page.locator(".details-sheet").innerText()).toLowerCase();
check(
  "mobile session details sheet shows real project/model/activity data",
  detailsSheetText.includes("project") &&
    detailsSheetText.includes("claude sonnet 4.5") &&
    detailsSheetText.includes("files involved") &&
    detailsSheetText.includes("recent activity"),
  detailsSheetText.slice(0, 200),
);
await page.locator('.details-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".details-sheet", { state: "detached" });
await sleep(150);

// 3b. Images (user attachment + tool result) render inline, link opens outside the app.
await page.waitForFunction(() => {
  const img = document.querySelector(".msg-user .image-thumb .msg-image");
  return Boolean(img && img.complete && img.naturalWidth > 0);
}, null, { timeout: 5000 });
check("user attached image renders inline", (await page.locator(".msg-user .image-thumb .msg-image").count()) >= 1);
await page.waitForFunction(() => {
  const img = document.querySelector(".tool-images .image-thumb .msg-image");
  return Boolean(img && img.complete && img.naturalWidth > 0);
}, null, { timeout: 5000 });
check("tool result image renders inline", (await page.locator(".tool-images .image-thumb .msg-image").count()) >= 1);
await page.locator('.md a[href*="pi.dev"]').first().scrollIntoViewIfNeeded();
await sleep(300);
await shot("25-links-images.png");
const linksBefore = await page.evaluate(() => window.__openedLinks.length);
await page.locator('.md a[href*="pi.dev"]').first().click();
await sleep(200);
const openedLinks = await page.evaluate(() => window.__openedLinks);
check("markdown link opens externally", openedLinks.length > linksBefore && openedLinks.some((item) => item.url.includes("pi.dev")) && page.url().startsWith(BASE), JSON.stringify(openedLinks));
await page.locator(".tool-images .image-thumb").first().scrollIntoViewIfNeeded();
await sleep(250);
await shot("26-tool-image.png");
await page.locator(".tool-images .image-thumb").first().click();
await page.waitForSelector(".image-lightbox img", { timeout: 5000 });
await page.waitForFunction(() => {
  const img = document.querySelector(".image-lightbox img");
  return Boolean(img && img.complete && img.naturalWidth > 0);
}, null, { timeout: 5000 });
check("clicking an image opens the lightbox", true);
await sleep(250);
await shot("27-image-lightbox.png");
await page.locator(".image-lightbox-close").click();
await page.waitForSelector(".image-lightbox", { state: "detached" });
const openedBeforeThinking = await page.evaluate(() => window.__openedLinks.length);
await page.locator(".thinking-head").last().click();
await page.waitForSelector('.thinking-body a.text-link[href*="pi.dev/thinking"]');
await page.locator('.thinking-body a.text-link[href*="pi.dev/thinking"]').click();
await sleep(200);
const thinkingLinks = await page.evaluate(() => window.__openedLinks);
check(
  "links inside thinking blocks are clickable",
  thinkingLinks.length > openedBeforeThinking && thinkingLinks.some((item) => item.url.includes("pi.dev/thinking")),
  JSON.stringify(thinkingLinks),
);

// 3c. Git changes sheet reads a real diff from the session working folder.
await page.locator('button[aria-label="Session tools"]').click();
await page.waitForSelector(".tools-sheet");
await page.locator(".tools-sheet .tool-action", { hasText: "Git changes" }).click();
await page.waitForSelector(".git-sheet", { timeout: 5000 });
await page.waitForSelector(".git-sheet .git-diff-line.add", { timeout: 8000 });
await sleep(300);
await shot("43-git-diff.png");
const gitText = await page.locator(".git-sheet").innerText();
check(
  "Git changes sheet shows the branch, changed files and real diff lines",
  gitText.includes("main") &&
    gitText.includes("src/auth.ts") &&
    gitText.includes("changed file") &&
    (await page.locator(".git-sheet .git-diff-line.add").count()) >= 1,
);
await page.locator('.git-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".git-sheet", { state: "detached" });

// 3d. Multi-session view shows two live sessions side by side and keeps both updated.
await page.locator('button[aria-label="Session tools"]').click();
await page.waitForSelector(".tools-sheet");
await page.locator(".tools-sheet .tool-action", { hasText: "Multi-session view" }).click();
await page.waitForSelector(".split-sheet", { timeout: 5000 });
await sleep(220);
check(
  "multi-session picker includes the current session and other live sessions",
  (await page.locator(".split-pick-item").count()) === 3 &&
    (await page.locator(".split-pick-item.active").innerText()).includes("refactor auth"),
);
await page.locator(".split-pick-item", { hasText: "api-keys" }).click();
await page.locator(".split-sheet .primary-btn").click();
await page.waitForSelector(".split-panes .split-pane", { timeout: 5000 });
await page.waitForFunction(() => document.querySelectorAll(".split-panes .split-pane").length === 2, null, { timeout: 5000 });
await sleep(350);
await shot("44-split-view.png");
const paneLabels = await page.locator(".split-pane .pane-title").allInnerTexts();
check(
  "multi-session view renders both live session panes",
  paneLabels.length === 2 && paneLabels.includes("api-keys") && paneLabels.includes("refactor auth"),
);
const liveTs = Date.now();
sent(extSecond, { type: "event", event: { type: "message_start", message: { role: "user", content: "Which routes still use the legacy key?", timestamp: liveTs } } });
sent(extSecond, { type: "event", event: { type: "message_end", message: { role: "user", content: "Which routes still use the legacy key?", timestamp: liveTs } } });
sent(extSecond, { type: "event", event: { type: "message_start", message: { role: "assistant", content: [{ type: "text", text: "Only /v1/legacy still uses the legacy key." }], stopReason: "stop", provider: "opencode-go", model: "deepseek-v4.1-flash", timestamp: liveTs + 1 } } });
sent(extSecond, { type: "event", event: { type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "Only /v1/legacy still uses the legacy key." }], stopReason: "stop", provider: "opencode-go", model: "deepseek-v4.1-flash", timestamp: liveTs + 1 } } });
await page.waitForFunction(() => {
  const panes = Array.from(document.querySelectorAll(".split-pane"));
  const pane = panes.find((el) => (el.textContent || "").includes("api-keys"));
  return Boolean(pane && (pane.textContent || "").includes("Only /v1/legacy still uses the legacy key."));
}, null, { timeout: 5000 });
check("non-focused split pane receives live updates through multi-session watch", true);
await page.locator(".split-pane", { hasText: "api-keys" }).locator(".pane-focus-btn").click();
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "api-keys", null, { timeout: 5000 });
await page.waitForFunction(() => {
  const focused = document.querySelector(".split-pane.focused");
  return Boolean(focused && (focused.textContent || "").includes("api-keys"));
}, null, { timeout: 5000 });
check("focusing a split pane switches the active session", true);
await page.locator(".split-pane", { hasText: "refactor auth" }).locator(".pane-focus-btn").click();
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "refactor auth", null, { timeout: 5000 });
await page.locator('button[aria-label="Session tools"]').click();
await page.waitForSelector(".tools-sheet");
await page.locator(".tools-sheet .tool-action", { hasText: "Exit multi-session view" }).click();
await page.waitForSelector(".split-board", { state: "detached" });
await sleep(200);

// 4. Drawer
await page.locator('button[aria-label="Open sessions"]').click();
await page.waitForSelector(".drawer");
await page.waitForSelector(".drawer .drawer-project-group", { timeout: 5000 });
const drawerGroupText = await page.locator(".drawer-project-groups").innerText();
check(
  "drawer groups sessions by project folder",
  (await page.locator(".drawer .drawer-project-group").count()) === 3 &&
    (await page.locator(".drawer .drawer-project-head").count()) === 3 &&
    drawerGroupText.includes("api-gateway") &&
    drawerGroupText.includes("my-app") &&
    drawerGroupText.includes("pi-mobile-app"),
);
await page.locator('.drawer select[aria-label="Group sessions"]').selectOption("flat");
await page.waitForFunction(() => !document.querySelector(".drawer .drawer-project-group"), null, { timeout: 5000 });
check(
  "drawer switches to a flat session list and back to projects",
  (await page.locator(".drawer .session-card").count()) === 3 &&
    (await page.locator('.drawer select[aria-label="Group sessions"]').inputValue()) === "flat",
);
await page.locator('.drawer select[aria-label="Group sessions"]').selectOption("project");
await page.waitForSelector(".drawer .drawer-project-group", { timeout: 5000 });
await sleep(300);
await shot("04-drawer.png");
check("drawer lists sessions", (await page.locator(".drawer .session-card").count()) === 3);

// 4b. Manual folders: create a folder, move a session into it, rename and delete it.
await page.locator('.drawer select[aria-label="Group sessions"]').selectOption("folders");
await page.waitForSelector(".drawer .drawer-folder-new-btn", { timeout: 5000 });
await page.locator(".drawer .drawer-folder-new-btn").click();
await page.waitForSelector('.drawer input[aria-label="New folder name"]', { timeout: 5000 });
await page.locator('.drawer input[aria-label="New folder name"]').fill("Focus");
await page.locator('.drawer button[aria-label="Create folder"]').click();
await page.waitForSelector('.drawer-folder-action[aria-label="Rename folder Focus"]', { timeout: 5000 });
await page.locator(".drawer-folder-group .session-card", { hasText: "deploy" }).locator('button[aria-label="Move session to folder"]').click();
await page.waitForSelector(".folder-picker-sheet", { timeout: 5000 });
await sleep(250);
await shot("50-move-folder.png");
await page.locator(".folder-picker-sheet .folder-picker-row", { hasText: "Focus" }).click();
await page.waitForFunction(
  () => {
    const focus = Array.from(document.querySelectorAll(".drawer-folder-group")).find(
      (group) => (group.querySelector(".drawer-project-name")?.textContent || "").trim() === "Focus",
    );
    return Boolean(
      focus &&
        Array.from(focus.querySelectorAll(".session-card")).some((card) => (card.textContent || "").includes("deploy")),
    );
  },
  null,
  { timeout: 5000 },
);
const unfiledText = await page.locator(".drawer-unfiled-group").innerText();
check(
  "drawer creates a manual folder and moves a session into it",
  unfiledText.includes("api-keys") && unfiledText.includes("refactor auth") && !unfiledText.includes("deploy"),
);
await sleep(250);
await shot("49-manual-folders.png");
await page.locator('.drawer-folder-action[aria-label="Rename folder Focus"]').click();
await page.waitForSelector('.drawer input[aria-label="Folder name for Focus"]', { timeout: 5000 });
await page.locator('.drawer input[aria-label="Folder name for Focus"]').fill("Priority");
await page.locator('.drawer button[aria-label="Save folder name"]').click();
await page.waitForSelector('.drawer-folder-action[aria-label="Rename folder Priority"]', { timeout: 5000 });
check(
  "manual folders can be renamed and deleted, unfiling their sessions",
  (await page.locator('.drawer-folder-action[aria-label="Delete folder Priority"]').count()) === 1,
);
await page.locator('.drawer-folder-action[aria-label="Delete folder Priority"]').click();
await page.waitForFunction(
  () => {
    const unfiled = document.querySelector(".drawer-unfiled-group");
    return Boolean(
      !document.querySelector(".drawer-folder-action") &&
        unfiled &&
        Array.from(unfiled.querySelectorAll(".session-card")).some((card) =>
          (card.textContent || "").includes("deploy"),
        ),
    );
  },
  null,
  { timeout: 5000 },
);
await page.locator('.drawer select[aria-label="Group sessions"]').selectOption("project");
await page.waitForSelector(".drawer .drawer-project-group", { timeout: 5000 });
await page.locator('.drawer button[aria-label="Close"]').click();
await sleep(200);

// 5. Send a prompt → streaming state with running tool card
await page.locator(".composer-input").fill("Run the auth tests again and show me the result");
await page.locator('.send-btn.ready').click();
await page.waitForSelector(".tool.tool-running", { timeout: 8000 });
await sleep(120);
await shot("05-streaming.png");
check("prompt reached the pi session", receivedPrompt === "Run the auth tests again and show me the result");
check("user message bubble appears", (await page.locator(".msg-user .bubble", { hasText: "Run the auth tests" }).count()) === 1);

// 6. Wait for completion
await page.waitForSelector(".status-pill.status-idle", { timeout: 12000 });
await page.waitForSelector(".msg-assistant .md >> text=refresh token", { timeout: 5000 });
await sleep(400);
await shot("06-chat-complete.png");
check("final streamed answer visible", (await page.locator(".msg-assistant .md", { hasText: "refresh token" }).count()) >= 1);
check("tool card completed", (await page.locator(".tool.tool-done").count()) >= 1);

// 7. Expand a tool card
await page.locator(".tool-head").last().click();
await page.waitForSelector(".tool-body");
await sleep(250);
await shot("07-tool-expanded.png");
check("tool details expand", (await page.locator(".tool-body .tool-pre").count()) >= 1);

// 8. Abort a live run with the stop button
await page.locator(".composer-input").fill("Escreve um resumo longo do que mudou");
await page.locator(".send-btn.ready").click();
await page.waitForSelector(".status-pill.status-running", { timeout: 5000 });
await page.waitForSelector(".msg-assistant .caret", { timeout: 5000 });
await sleep(300);
await shot("08-streaming-text.png");
await page.locator('button[aria-label="Abort"]').click();
await page.waitForSelector(".status-pill.status-idle", { timeout: 5000 });
await page.waitForSelector(".msg-aborted", { timeout: 5000 });
await sleep(250);
await shot("09-aborted.png");
check("abort command reaches the pi session", abortReceived === true);
check("aborted message is marked", (await page.locator(".msg-aborted").count()) === 1);

// 10. Dialog from a session answered on the phone
await page.locator('button[aria-label="Open sessions"]').click();
await page.waitForSelector(".drawer");
await page.locator(".drawer .session-card", { hasText: "deploy" }).click();
await page.waitForSelector(".dialog-sheet");
await sleep(400);
await shot("10-dialog.png");
check("dialog from pi appears in the app", (await page.locator(".dialog-title").innerText()) === "Allow production deploy?");
check("dialog offers cancel and confirm", (await page.locator(".dialog-buttons .ghost-btn").count()) === 1 && (await page.locator(".dialog-buttons .primary-btn").count()) === 1);
await page.locator(".dialog-buttons .ghost-btn").click();
await page.waitForSelector(".dialog-sheet", { state: "detached" });
for (let i = 0; i < 20 && !dialogResponse; i++) await sleep(100);
check("dialog answer reaches the session", dialogResponse?.confirmed === false, JSON.stringify(dialogResponse));

// 10b. Centralized approval inbox answers a request belonging to a non-active session.
await page.locator('button[aria-label="Open sessions"]').click();
await page.waitForSelector(".drawer");
await page.locator(".drawer .session-card", { hasText: "refactor auth" }).click();
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "refactor auth", null, { timeout: 8000 });
await sleep(250);
sent(extDialog, {
  type: "attach",
  session: { ...dialogSummary, uiPrompt: { ...dialogSummary.uiPrompt, requestId: "dlg-confirm-2" } },
  messages: dialogMessages,
});
await sleep(500);
await page.locator('button[aria-label="Session tools"]').click();
await page.waitForSelector(".tools-sheet");
await page.locator(".tools-sheet .tool-action", { hasText: "Approval inbox" }).click();
await page.waitForSelector(".inbox-sheet", { timeout: 5000 });
await page.waitForSelector(".inbox-sheet .inbox-item", { timeout: 5000 });
const inboxText2 = await page.locator(".inbox-sheet").innerText();
check(
  "approval inbox lists a new pending request from another session",
  inboxText2.includes("deploy") && inboxText2.includes("Allow production deploy?"),
);
await page.locator(".inbox-sheet .inbox-item", { hasText: "Allow production deploy?" }).click();
await page.waitForSelector(".dialog-sheet", { timeout: 5000 });
check(
  "approval inbox opens the real Agent request dialog",
  (await page.locator(".dialog-title").innerText()) === "Allow production deploy?",
);
await page.locator(".dialog-buttons .primary-btn").click();
await page.waitForSelector(".dialog-sheet", { state: "detached" });
await page.waitForSelector(".inbox-empty", { timeout: 5000 });
for (let i = 0; i < 20 && dialogResponse?.confirmed !== true; i++) await sleep(100);
check(
  "approval inbox answers the request for a non-active session",
  dialogResponse?.confirmed === true,
  JSON.stringify(dialogResponse),
);
await page.locator('.inbox-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".inbox-sheet", { state: "detached" });
await sleep(180);

// 11. Start a new session sheet from the drawer
await page.locator('button[aria-label="Open sessions"]').click();
await page.waitForSelector(".drawer");
await page.locator(".drawer .ghost-btn.accent").click();
await page.waitForSelector(".sheet");
await page.waitForFunction(() => document.querySelectorAll(".project-item").length > 0, null, { timeout: 6000 });
await sleep(350);
await shot("11-new-session.png");
check("new session sheet lists project folders", (await page.locator(".project-item").count()) >= 1);
await page.locator(".project-item").first().click();
const cwdValue = await page.locator(".sheet input.mono").inputValue();
check("selecting a project fills the folder field", cwdValue.length > 0);
await page.locator('.sheet button[aria-label="Close"]').click();
await page.waitForSelector(".sheet", { state: "detached" });

// 12. Slash commands, @ files, /resume sheet and model picker
await page.locator('button[aria-label="Open sessions"]').click();
await page.waitForSelector(".drawer");
await page.locator(".drawer .session-card", { hasText: "refactor auth" }).click();
await page.waitForSelector(".chat-shell");
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "refactor auth", null, { timeout: 8000 });
await sleep(350);

await page.locator(".composer-input").fill("/");
await page.waitForSelector(".cmd-palette .palette-item", { timeout: 5000 });
await sleep(250);
await shot("16-slash-commands.png");
const paletteTexts = await page.locator(".cmd-palette .palette-item").allInnerTexts();
check("slash palette lists pi commands and built-ins", paletteTexts.some((t) => t.includes("/review")) && paletteTexts.some((t) => t.includes("/model")), paletteTexts.join(" | "));

await page.locator(".composer-input").fill("/name refactor auth v2");
await page.locator(".send-btn.ready").click();
for (let i = 0; i < 40 && nameSetTo !== "refactor auth v2"; i++) await sleep(100);
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "refactor auth v2", null, { timeout: 5000 });
check("/name command renames the session from the app", nameSetTo === "refactor auth v2");

await page.locator(".composer-input").fill("olha @");
await page.waitForSelector(".file-palette .palette-item", { timeout: 5000 });
await sleep(250);
await shot("17-at-files.png");
check("@ palette lists project files", (await page.locator(".file-palette .palette-item").count()) >= 1);
await page.locator(".file-palette .palette-item").first().click();
await sleep(180);
const afterAt = await page.locator(".composer-input").inputValue();
check("picking a file inserts @path", /^olha @\S+/.test(afterAt), afterAt);
await page.locator(".composer-input").fill("");

await page.locator(".composer-input").fill("/resume");
await page.locator(".send-btn.ready").click();
await page.waitForSelector(".saved-sheet", { timeout: 5000 });
await page.waitForSelector(".saved-sheet .saved-card", { timeout: 5000 });
await sleep(300);
await shot("18-resume-sheet.png");
const savedTexts = await page.locator(".saved-sheet .saved-card").allInnerTexts();
check("/resume sheet lists saved sessions of this folder", savedTexts.some((t) => t.includes("export json")), savedTexts.join(" | "));
await page.locator('.saved-sheet button[aria-label="Close"]').click();
await page.waitForSelector(".saved-sheet", { state: "detached" });

await page.locator(".composer-input").fill("/model");
await page.locator(".send-btn.ready").click();
await page.waitForSelector(".picker-sheet .picker-item", { timeout: 5000 });
await sleep(300);
await shot("19-model-picker.png");
const modelTexts = await page.locator(".picker-sheet .picker-item").allInnerTexts();
check("/model opens the model picker", modelTexts.some((t) => t.includes("Claude Sonnet 4.5")) && modelTexts.some((t) => t.includes("DeepSeek V4.1 Flash")));
await page.locator(".picker-sheet .picker-item", { hasText: "DeepSeek V4.1 Flash" }).click();
for (let i = 0; i < 40 && !modelSetTo; i++) await sleep(100);
await page.waitForSelector(".picker-sheet", { state: "detached", timeout: 5000 });
check("picking a model applies it", modelSetTo === "opencode-go/deepseek-v4.1-flash");

// 13. Web/desktop version screenshots (the same PWA served by the hub).
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForSelector(".desktop-sidebar");
await sleep(500);
await shot("31-web-chat.png");
const desktopChat = await page.evaluate(() => {
  const shell = document.querySelector(".chat-shell")?.getBoundingClientRect();
  const sidebar = document.querySelector(".desktop-sidebar")?.getBoundingClientRect();
  const main = document.querySelector(".chat-main")?.getBoundingClientRect();
  const messages = document.querySelector(".messages-inner")?.getBoundingClientRect();
  return {
    shellW: shell?.width || 0,
    shellH: shell?.height || 0,
    sidebarW: sidebar?.width || 0,
    mainW: main?.width || 0,
    messagesW: messages?.width || 0,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});
check(
  "desktop chat fills the viewport with a persistent sessions sidebar",
  desktopChat.shellW >= 1240 &&
    desktopChat.shellH >= 700 &&
    desktopChat.sidebarW >= 300 &&
    desktopChat.mainW >= 800 &&
    desktopChat.scrollW <= desktopChat.innerW + 1,
  JSON.stringify(desktopChat),
);
check(
  "desktop chat conversation uses a wide readable column",
  desktopChat.messagesW >= 700 && desktopChat.messagesW <= 1100,
  JSON.stringify(desktopChat),
);

// 12a. Desktop multi-session split view.
await page.locator('button[aria-label="Multi-session view"]').click();
await page.waitForSelector(".split-sheet", { timeout: 5000 });
await page.locator(".split-pick-item", { hasText: "api-keys" }).click();
await page.locator(".split-sheet .primary-btn").click();
await page.waitForSelector(".split-panes .split-pane", { timeout: 5000 });
await page.waitForFunction(() => document.querySelectorAll(".split-panes .split-pane").length === 2, null, { timeout: 5000 });
await sleep(350);
await shot("45-desktop-split.png");
const desktopSplit = await page.evaluate(() => {
  const panes = Array.from(document.querySelectorAll(".split-pane")).map((el) => el.getBoundingClientRect());
  const board = document.querySelector(".split-board")?.getBoundingClientRect();
  return {
    paneCount: panes.length,
    paneWidths: panes.map((rect) => rect.width),
    paneHeights: panes.map((rect) => rect.height),
    boardW: board?.width || 0,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});
check(
  "desktop split view lays out readable side-by-side panes",
  desktopSplit.paneCount === 2 &&
    desktopSplit.paneWidths.every((width) => width >= 280) &&
    desktopSplit.paneHeights.every((height) => height >= 400) &&
    desktopSplit.scrollW <= desktopSplit.innerW + 1,
  JSON.stringify(desktopSplit),
);
await page.locator('button[aria-label="Multi-session view"]').click();
await page.waitForSelector(".split-board", { state: "detached" });
await sleep(250);

// 13a. Wide desktop workspace adds a collapsible session details panel.
await page.setViewportSize({ width: 1600, height: 900 });
await page.waitForSelector(".session-details-panel", { timeout: 5000 });
await sleep(450);
await shot("37-desktop-workspace.png");
const desktopWide = await page.evaluate(() => {
  const shell = document.querySelector(".chat-shell")?.getBoundingClientRect();
  const sidebar = document.querySelector(".desktop-sidebar")?.getBoundingClientRect();
  const main = document.querySelector(".chat-main")?.getBoundingClientRect();
  const details = document.querySelector(".session-details-panel")?.getBoundingClientRect();
  return {
    shellW: shell?.width || 0,
    sidebarW: sidebar?.width || 0,
    mainW: main?.width || 0,
    detailsW: details?.width || 0,
    detailsText: document.querySelector(".session-details-panel")?.textContent || "",
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});
check(
  "wide desktop workspace shows a collapsible session details panel with real data",
  desktopWide.shellW >= 1560 &&
    desktopWide.sidebarW >= 300 &&
    desktopWide.mainW >= 800 &&
    desktopWide.detailsW >= 280 &&
    desktopWide.detailsText.includes("Project") &&
    desktopWide.detailsText.includes("DeepSeek V4.1 Flash") &&
    desktopWide.scrollW <= desktopWide.innerW + 1,
  JSON.stringify(desktopWide),
);
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForFunction(() => !document.querySelector(".session-details-panel"), null, { timeout: 5000 });
check("desktop session details panel collapses when horizontal space is limited", (await page.locator(".session-details-panel").count()) === 0);
await sleep(300);
await page.locator(".desktop-sidebar .ghost-btn", { hasText: "All sessions" }).click();
await page.waitForSelector(".sessions-page");
await sleep(450);
await shot("32-web-sessions.png");
const desktopSessions = await page.evaluate(() => {
  const pageRect = document.querySelector(".sessions-page")?.getBoundingClientRect();
  const aside = document.querySelector(".sessions-aside")?.getBoundingClientRect();
  const columns = document.querySelector(".sessions-columns");
  const columnsRect = columns?.getBoundingClientRect();
  const sections = Array.from(document.querySelectorAll(".sessions-section")).map((el) => el.getBoundingClientRect().width);
  return {
    pageW: pageRect?.width || 0,
    asideW: aside?.width || 0,
    columnsDisplay: columns ? getComputedStyle(columns).display : "",
    columnsW: columnsRect?.width || 0,
    sections,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});
check(
  "desktop sessions screen uses a wide multi-column layout",
  desktopSessions.pageW >= 1100 &&
    desktopSessions.asideW >= 260 &&
    desktopSessions.columnsDisplay === "grid" &&
    desktopSessions.columnsW >= 700 &&
    desktopSessions.sections.length === 2 &&
    desktopSessions.sections.every((width) => width >= 300) &&
    desktopSessions.scrollW <= desktopSessions.innerW + 1,
  JSON.stringify(desktopSessions),
);

// 13a2. Multi-computer support: save a second hub profile and switch between computers.
await page.locator('button[aria-label="Computers"]').click();
await page.waitForSelector(".computers-sheet", { timeout: 5000 });
await page.locator(".computers-sheet .computer-add-btn").click();
await page.waitForSelector(".pairing-card");
await page.waitForSelector(".pairing-back-btn");
await page.locator(".pairing-card input.field-input.mono").first().fill(`http://localhost:${PORT}`);
await page.locator(".pairing-card .code-input").fill(PAIR);
await page.locator('.pairing-card button[type="submit"]').click();
await page.waitForSelector(".sessions-page", { timeout: 8000 });
await page.waitForSelector(".sessions-section:not(.saved-section) .session-card", { timeout: 8000 });
await sleep(400);
await page.locator('button[aria-label="Computers"]').click();
await page.waitForSelector(".computers-sheet", { timeout: 5000 });
await sleep(300);
await shot("46-computers.png");
const computerText = await page.locator(".computers-sheet").innerText();
check(
  "computers sheet lists paired computers and keeps the current one marked",
  (await page.locator(".computers-sheet .computer-row").count()) === 2 &&
    computerText.includes("localhost") &&
    computerText.includes(`127.0.0.1:${PORT}`) &&
    (await page.locator(".computers-sheet .computer-row.current").innerText()).includes("localhost"),
);
await page.locator(".computers-sheet .computer-open", { hasText: `127.0.0.1:${PORT}` }).click();
await page.waitForSelector(".sessions-page", { timeout: 8000 });
await sleep(500);
const activeComputer = await page.evaluate(() => localStorage.getItem("pi-mobile.active-computer.v1"));
check(
  "switching to another saved computer reconnects the active hub",
  activeComputer === `http://127.0.0.1:${PORT}`,
  JSON.stringify(activeComputer),
);

// 13b. Desktop pairing screen documents the connect-from-pi flow.
await page.evaluate(() => localStorage.clear());
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await page.waitForSelector(".pairing-card");
await page.waitForSelector(".connect-card", { state: "visible" });
await sleep(450);
await shot("33-web-pairing.png");
const desktopPairing = await page.evaluate(() => {
  const shell = document.querySelector(".pairing-shell");
  const connect = document.querySelector(".connect-card");
  const connectRect = connect?.getBoundingClientRect();
  const qr = document.querySelector(".pairing-qr-card .qr-code");
  const qrRect = qr?.getBoundingClientRect();
  const qrPath = qr?.querySelector("path");
  return {
    shellDisplay: shell ? getComputedStyle(shell).display : "",
    connectW: connectRect?.width || 0,
    connectText: connect?.textContent || "",
    qrW: qrRect?.width || 0,
    qrH: qrRect?.height || 0,
    qrPathLen: qrPath?.getAttribute("d")?.length || 0,
    qrLabel: qr?.getAttribute("aria-label") || "",
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});
check(
  "desktop pairing shows the pi connection steps",
  desktopPairing.shellDisplay === "grid" &&
    desktopPairing.connectW >= 350 &&
    desktopPairing.connectText.includes("/mobile") &&
    desktopPairing.connectText.includes("Pairing code") &&
    desktopPairing.scrollW <= desktopPairing.innerW + 1,
  JSON.stringify(desktopPairing),
);
check(
  "desktop pairing shows a scannable QR code for the PWA URL",
  desktopPairing.qrW >= 100 &&
    desktopPairing.qrH >= 100 &&
    desktopPairing.qrPathLen > 200 &&
    desktopPairing.qrLabel.includes("http"),
  JSON.stringify(desktopPairing),
);

// 14. Android browser shows the APK download popup backed by GitHub Releases.
const androidContext = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "en-US",
  colorScheme: "dark",
  userAgent:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
});
const androidPage = await androidContext.newPage();
await androidPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
await androidPage.waitForSelector(".android-prompt-card");
await sleep(400);
await androidPage.screenshot({ path: path.join(SHOTS, "34-android-install-prompt.png") });
console.log("📸", "34-android-install-prompt.png");
const androidDownloadHref = await androidPage.locator(".android-download-btn").getAttribute("href");
check(
  "Android browser shows an install popup with the GitHub APK URL",
  androidDownloadHref === "https://github.com/offclocklabs/pi-mobile-app/releases/latest/download/Pi-Mobile-debug.apk" &&
    (await androidPage.locator(".android-download-btn").innerText()).includes("Download APK from GitHub"),
  JSON.stringify(androidDownloadHref),
);
await androidPage.locator(".android-prompt-card .ghost-btn").click();
await androidPage.waitForSelector(".android-prompt-card", { state: "detached" });
await androidPage.reload({ waitUntil: "networkidle" });
check("Android install prompt can be dismissed to continue in the browser", (await androidPage.locator(".android-prompt-card").count()) === 0);
await androidPage.goto(`${BASE}/#pair=${PAIR}`, { waitUntil: "networkidle" });
await androidPage.reload({ waitUntil: "networkidle" });
await androidPage.waitForSelector(".sessions-page");
await androidPage.waitForSelector(".android-app-cta");
await sleep(400);
await androidPage.screenshot({ path: path.join(SHOTS, "35-android-sessions-apk-cta.png") });
console.log("📸", "35-android-sessions-apk-cta.png");
const androidCtaHref = await androidPage.locator(".android-app-cta").getAttribute("href");
check(
  "Android sessions screen highlights the APK download after continuing in browser",
  androidCtaHref === "https://github.com/offclocklabs/pi-mobile-app/releases/latest/download/Pi-Mobile-debug.apk" &&
    (await androidPage.locator(".android-app-cta").innerText()).includes("Get the Android app"),
  JSON.stringify(androidCtaHref),
);
await androidContext.close();

// 15. Foreground notification routing: silent for the active session, in-app toast for another session.
await page.goto(`${BASE}/#pair=${PAIR}`, { waitUntil: "networkidle" });
await page.reload({ waitUntil: "networkidle" });
await page.waitForSelector(".sessions-page");
await page.locator(".session-card", { hasText: "api-keys" }).click();
await page.waitForSelector(".chat-shell");
await page.waitForFunction(() => document.querySelector(".topbar-name")?.textContent === "api-keys", null, { timeout: 8000 });
await sleep(250);
sent(extSecond, { type: "event", event: { type: "agent_start" } });
sent(extSecond, { type: "event", event: { type: "agent_settled", aborted: false } });
await sleep(600);
check(
  "active session finish stays silent while the app is visible",
  (await page.locator(".toast", { hasText: 'Session "api-keys" finished' }).count()) === 0,
);
sent(extMain, { type: "event", event: { type: "agent_start" } });
sent(extMain, { type: "event", event: { type: "agent_settled", aborted: false } });
await page.waitForFunction(
  () => Array.from(document.querySelectorAll(".toast")).some((el) => (el.textContent || "").includes('Session "refactor auth v2" finished')),
  null,
  { timeout: 5000 },
);
await sleep(250);
await shot("36-inapp-notification.png");
check(
  "another session finishing shows an in-app toast while the app is visible",
  (await page.locator(".toast", { hasText: 'Session "refactor auth v2" finished' }).count()) === 1,
);

// 16. Select text in a chat message to quote it into the prompt or reply inline.
const quoteContext = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "en-US",
  colorScheme: "dark",
});
const quotePage = await quoteContext.newPage();
quotePage.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
quotePage.on("pageerror", (err) => consoleErrors.push(String(err)));
const shotQuote = async (name) => {
  await quotePage.screenshot({ path: path.join(SHOTS, name) });
  console.log("📸", name);
};
const selectTextInMessage = async (p, needle) =>
  p.evaluate((text) => {
    const rows = Array.from(document.querySelectorAll(".messages-region .msg-row")).reverse();
    for (const row of rows) {
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let node;
      while ((node = walker.nextNode())) nodes.push(node);
      for (let n = nodes.length - 1; n >= 0; n--) {
        const value = nodes[n].nodeValue || "";
        const index = value.lastIndexOf(text);
        if (index >= 0) {
          row.scrollIntoView({ block: "center" });
          const range = document.createRange();
          range.setStart(nodes[n], index);
          range.setEnd(nodes[n], index + text.length);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          document.dispatchEvent(new Event("selectionchange"));
          return true;
        }
      }
    }
    return false;
  }, needle);
const waitReplyIdle = async (p) => {
  for (let i = 0; i < 80; i++) {
    if ((await p.locator(".working").count()) > 0) break;
    await sleep(50);
  }
  await p.waitForFunction(() => !document.querySelector(".working"), null, { timeout: 15000 });
  await sleep(200);
};
await quotePage.goto(`${BASE}/#pair=${PAIR}`, { waitUntil: "networkidle" });
await quotePage.waitForSelector(".session-card");
await quotePage.locator(".session-card", { hasText: "refactor auth" }).click();
await quotePage.waitForSelector(".chat-shell");
await quotePage.waitForSelector(".msg-assistant");
await sleep(350);

const excerpt = "Let me know if you have any questions.";
check(
  "selecting chat text opens reply and quote actions",
  (await selectTextInMessage(quotePage, excerpt)) === true &&
    (await quotePage.locator(".selection-toolbar").count()) === 1 &&
    (await quotePage.locator('.selection-toolbar button[aria-label="Reply to selected text"]').count()) === 1 &&
    (await quotePage.locator('.selection-toolbar button[aria-label="Quote selected text in the prompt"]').count()) === 1,
);
await sleep(250);
await shotQuote("51-selection-toolbar.png");
await quotePage.locator('.selection-toolbar button[aria-label="Quote selected text in the prompt"]').click();
await quotePage.waitForSelector(".composer-quote", { timeout: 5000 });
await sleep(200);
check(
  "Quote puts the selected text in a composer quote block and focuses the prompt",
  (await quotePage.locator(".composer-quote").innerText()).includes(excerpt) &&
    (await quotePage.evaluate(() => document.activeElement?.classList.contains("composer-input"))) === true,
);
await quotePage.locator(".composer-input").fill("Why is this important?");
await sleep(200);
await shotQuote("52-quote-prompt.png");
const quotedExpected = `> ${excerpt}\n\nWhy is this important?`;
receivedPrompt = null;
await quotePage.locator(".send-btn.ready").click();
for (let i = 0; i < 80 && receivedPrompt !== quotedExpected; i++) await sleep(100);
await quotePage.waitForSelector(".msg-user .bubble blockquote", { timeout: 5000 });
const quotedBubble = await quotePage
  .locator(".msg-user .bubble", { hasText: "Why is this important?" })
  .last()
  .innerText();
await quotePage.waitForFunction(() => !document.querySelector(".composer-quote"), null, { timeout: 5000 });
check(
  "quoted prompt sends the selection and reply with a visible quote in chat",
  receivedPrompt === quotedExpected &&
    quotedBubble.includes("Let me know if you have any questions.") &&
    quotedBubble.includes("Why is this important?"),
  JSON.stringify(receivedPrompt),
);
await waitReplyIdle(quotePage);

const inlineExcerpt = "Want me to add a refresh token test?";
check("selecting follow-up text shows the selection toolbar again", (await selectTextInMessage(quotePage, inlineExcerpt)) === true);
await quotePage.waitForSelector(".selection-toolbar", { timeout: 5000 });
await quotePage.locator('.selection-toolbar button[aria-label="Reply to selected text"]').click();
await quotePage.waitForSelector(".inline-reply", { timeout: 5000 });
await sleep(200);
check(
  "Reply opens an inline reply block under the message with the excerpt",
  (await quotePage.locator(".inline-reply").innerText()).includes(inlineExcerpt) &&
    (await quotePage.evaluate(() => document.activeElement?.classList.contains("inline-reply-input"))) === true,
);
await quotePage.locator(".inline-reply-input").fill("Yes, please add one.");
await sleep(200);
await shotQuote("53-inline-reply.png");
const inlineExpected = `> ${inlineExcerpt}\n\nYes, please add one.`;
receivedPrompt = null;
await quotePage.locator(".inline-reply-send").click();
for (let i = 0; i < 80 && receivedPrompt !== inlineExpected; i++) await sleep(100);
await quotePage.waitForSelector(".inline-reply", { state: "detached", timeout: 5000 });
await quotePage.waitForSelector(".msg-user .bubble blockquote", { timeout: 5000 });
const inlineBubble = await quotePage
  .locator(".msg-user .bubble", { hasText: "Yes, please add one." })
  .last()
  .innerText();
check(
  "inline reply sends the quoted excerpt with the reply and closes the block",
  receivedPrompt === inlineExpected &&
    inlineBubble.includes(inlineExcerpt) &&
    inlineBubble.includes("Yes, please add one."),
  JSON.stringify(receivedPrompt),
);
await waitReplyIdle(quotePage);

await selectTextInMessage(quotePage, inlineExcerpt);
await quotePage.waitForSelector(".selection-toolbar", { timeout: 5000 });
await quotePage.keyboard.press("Escape");
await quotePage.waitForSelector(".selection-toolbar", { state: "detached", timeout: 5000 });
check(
  "Escape dismisses the selection toolbar and clears the selection",
  (await quotePage.locator(".selection-toolbar").count()) === 0 &&
    (await quotePage.evaluate(() => Boolean(window.getSelection()?.isCollapsed))) === true,
);

// 17. Attach any file type (not only images): the hub saves it for pi and adds its path.
const pdfBytes = Buffer.from("%PDF-1.4\nPi Mobile attachment fixture\n\x00\x01\xff\n", "latin1");
await quotePage.locator(".composer-file-input").setInputFiles({
  name: "release-notes.pdf",
  mimeType: "application/pdf",
  buffer: pdfBytes,
});
await quotePage.waitForSelector(".composer-attachments .attachment-chip.file-attachment", { timeout: 5000 });
const fileChipText = await quotePage.locator(".attachment-chip.file-attachment").innerText();
check(
  "non-image attachments show a file chip with name and size",
  fileChipText.includes("release-notes.pdf") &&
    /[0-9.]+\s?(B|KB|MB)/.test(fileChipText) &&
    (await quotePage.locator(".attachment-chip.file-attachment img").count()) === 0,
  fileChipText,
);
await sleep(250);
await shotQuote("54-file-attachment.png");
await quotePage.locator(".composer-input").fill("Summarize the attached file.");
receivedPrompt = null;
await quotePage.locator(".send-btn.ready").click();
for (let i = 0; i < 80 && !(receivedPrompt || "").includes("release-notes.pdf"); i++) await sleep(100);
const filePrompt = receivedPrompt || "";
const savedLine = filePrompt.split("\n").find((line) => line.includes("release-notes.pdf")) || "";
const savedPath = savedLine.slice(savedLine.lastIndexOf("): ") + 3).trim();
const savedBytes = savedPath && fs.existsSync(savedPath) ? fs.readFileSync(savedPath) : null;
check(
  "sending a file uploads it to the hub and includes its path in the prompt",
  filePrompt.includes("Attached files saved on the computer:") &&
    filePrompt.includes("Summarize the attached file.") &&
    savedPath.includes("/uploads/") &&
    savedPath.includes("sess-demo-1") &&
    Boolean(savedBytes && savedBytes.equals(pdfBytes)),
  JSON.stringify({ savedPath, bytes: savedBytes?.length }),
);
await quotePage.waitForFunction(
  () => !document.querySelector(".composer-attachments .attachment-chip"),
  null,
  { timeout: 5000 },
);
await quotePage.waitForSelector(".msg-user .bubble", { hasText: "release-notes.pdf", timeout: 5000 });
check(
  "sent file prompt renders in the user bubble and clears the attachment strip",
  (await quotePage.locator(".msg-user .bubble", { hasText: "release-notes.pdf" }).count()) >= 1 &&
    (await quotePage.locator(".composer-attachments .attachment-chip").count()) === 0,
);
await waitReplyIdle(quotePage);

// 17b. Files above the old 10 MB limit are accepted up to 20 MB.
const largeBytes = Buffer.alloc(10.5 * 1024 * 1024, 0x5a);
await quotePage.locator(".composer-file-input").setInputFiles({
  name: "dataset.bin",
  mimeType: "application/octet-stream",
  buffer: largeBytes,
});
await quotePage.waitForSelector(".composer-attachments .attachment-chip.file-attachment", { timeout: 8000 });
const largeChipText = await quotePage.locator(".attachment-chip.file-attachment").innerText();
await quotePage.locator(".composer-input").fill("Inspect the large dataset.");
receivedPrompt = null;
await quotePage.locator(".send-btn.ready").click();
for (let i = 0; i < 100 && !(receivedPrompt || "").includes("dataset.bin"); i++) await sleep(100);
const largePrompt = receivedPrompt || "";
const largeLine = largePrompt.split("\n").find((line) => line.includes("dataset.bin")) || "";
const largePath = largeLine.slice(largeLine.lastIndexOf("): ") + 3).trim();
const largeSaved = largePath && fs.existsSync(largePath) ? fs.readFileSync(largePath) : null;
check(
  "files above 10 MB are accepted and uploaded up to 20 MB",
  largeChipText.includes("dataset.bin") &&
    largeChipText.includes("10.5 MB") &&
    largePrompt.includes("Attached files saved on the computer:") &&
    Boolean(largeSaved && largeSaved.length === largeBytes.length && largeSaved[0] === 0x5a && largeSaved[largeSaved.length - 1] === 0x5a),
  JSON.stringify({ chip: largeChipText, saved: largeSaved?.length }),
);
await waitReplyIdle(quotePage);
await quoteContext.close();

check("no browser console errors", consoleErrors.length === 0);
if (consoleErrors.length) console.log("console errors:", consoleErrors);

await browser.close();
extMain.close();
extSecond.close();
extDialog.close();
hub.kill("SIGTERM");
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed. Screenshots in docs/screens/`);
