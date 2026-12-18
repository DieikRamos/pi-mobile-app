export type TextBlock = { type: "text"; text: string };
export type ThinkingBlock = { type: "thinking"; thinking: string; redacted?: boolean };
export type ImageBlock = {
  type: "image";
  data?: string;
  mimeType?: string;
  source?: { type?: string; media_type?: string; mimeType?: string; data?: string };
};
export type PromptImage = { type: "image"; data: string; mimeType: string };
export type PromptFile = { name: string; mimeType: string; data: string };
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

export type UiPrompt = {
  kind: string;
  title?: string;
  requestId?: string;
  message?: string;
  options?: string[];
  placeholder?: string;
  prefill?: string;
  timeout?: number;
} | null;

export type DialogResponse = { cancelled?: boolean; confirmed?: boolean; value?: string };

export type ProjectSuggestion = { path: string; name: string; lastUsed?: number };

export type CommandInfo = { name: string; description?: string; source?: string };

export type FileSuggestion = { path: string; name: string };

export type SavedSession = {
  path: string;
  id: string;
  cwd: string;
  name?: string;
  preview?: string;
  messageCount: number;
  model?: ModelInfo | null;
  updatedAt: number;
  createdAt?: number;
  live?: boolean;
  liveSessionId?: string;
};

export type ToastItem = { id: string; message: string; type: string; sessionId?: string };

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
  managed?: boolean;
  sleeping?: boolean;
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

export type ConnectionProfile = Connection & {
  hostname?: string;
  label?: string;
  lastConnectedAt?: number;
};

export type WorkspaceFolder = { id: string; name: string };

export type WorkspacePrefs = {
  pinned: string[];
  archived: string[];
  hiddenProjects: string[];
  folders: WorkspaceFolder[];
  sessionFolders: Record<string, string>;
};

export type GitFileChange = {
  path: string;
  status: string;
  staged: boolean;
  unstaged: boolean;
};

export type GitDiffData = {
  branch: string;
  tracking?: string;
  files: GitFileChange[];
  diff: string;
  truncated: boolean;
  clean: boolean;
  error?: string;
  root?: string;
};

export type HubEvent = Record<string, any> & { type: string };
