export type TextBlock = { type: "text"; text: string };
export type ThinkingBlock = { type: "thinking"; thinking: string; redacted?: boolean };
export type ImageBlock = { type: "image"; data?: string; mimeType?: string };
export type ToolCallBlock = {
  type: "toolCall";
  id?: string;
  name?: string;
  arguments?: unknown;
  args?: unknown;
  _partialArgs?: string;
};
export type ContentBlock = TextBlock | ThinkingBlock | ImageBlock | ToolCallBlock;

export type AgentMessage = {
  role: string;
  content?: string | ContentBlock[];
  timestamp: number;
  stopReason?: string;
  errorMessage?: string;
  model?: string;
  provider?: string;
  usage?: {
    input?: number;
    output?: number;
    totalTokens?: number;
    cost?: { total?: number };
  };
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
  customType?: string;
  summary?: string;
  display?: boolean;
  _streaming?: boolean;
};

export type ModelInfo = { provider?: string; id?: string; name?: string };

export type UiPrompt = { kind: string; title?: string } | null;

export type SessionStatus = "idle" | "running" | "waiting";

export type SessionSummary = {
  id: string;
  name?: string;
  cwd: string;
  model: ModelInfo | null;
  thinkingLevel?: string;
  status: SessionStatus;
  uiPrompt?: UiPrompt;
  startedAt: number;
  updatedAt: number;
  hostname?: string;
  pid?: number;
  messageCount: number;
  preview: string;
  offline?: boolean;
};

export type ToolRun = {
  status: "running" | "done" | "error";
  output?: string;
  durationMs?: number;
  isError?: boolean;
};

export type SessionDetail = SessionSummary & {
  messages: AgentMessage[];
  toolRuns?: Record<string, ToolRun>;
};

export type Connection = { baseUrl: string; token: string };

export type HubEvent = Record<string, any> & { type: string };
