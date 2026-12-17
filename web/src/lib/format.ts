export function relativeTime(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return "agora";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} d`;
  return new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function formatDuration(ms?: number): string {
  if (ms === undefined || ms === null || Number.isNaN(ms)) return "";
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0)} s`;
  const min = Math.floor(sec / 60);
  const rest = Math.round(sec % 60);
  return `${min}m ${rest}s`;
}

export function formatElapsed(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`;
}

export function baseName(path?: string): string {
  if (!path) return "";
  const trimmed = path.replace(/[\\/]+$/, "");
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || trimmed;
}

export function homeShorten(path?: string): string {
  if (!path) return "";
  const match = path.match(/^(\/home\/[^/]+|\/Users\/[^/]+)/);
  if (match) return "~" + path.slice(match[0].length);
  return path;
}

export function stripAnsi(text: string): string {
  if (!text) return "";
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function toolArgs(block: { arguments?: unknown; args?: unknown }): Record<string, any> {
  const raw = (block.arguments ?? block.args ?? {}) as any;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, any>;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      /* not JSON yet */
    }
  }
  return {};
}

export function toolSummary(name: string, args: Record<string, any>): string {
  const pick = (...keys: string[]): string => {
    for (const key of keys) {
      const value = args?.[key];
      if (typeof value === "string" && value.trim()) return value.replace(/\s+/g, " ").trim();
    }
    return "";
  };
  switch (name) {
    case "bash":
    case "powershell":
      return pick("command", "cmd");
    case "read":
    case "write":
    case "edit":
      return pick("path", "file_path", "filePath");
    case "grep":
    case "find":
      return [pick("pattern"), pick("path")].filter(Boolean).join("  ");
    case "ls":
      return pick("path");
    case "web_search":
      return pick("query") || (Array.isArray(args?.queries) ? args.queries.join(" · ") : "");
    case "fetch_content":
      return pick("url") || (Array.isArray(args?.urls) ? args.urls.join(" · ") : "");
    case "codemode":
      return pick("description", "code");
    default: {
      for (const value of Object.values(args || {})) {
        if (typeof value === "string" && value.trim()) return value.replace(/\s+/g, " ").trim();
      }
      return "";
    }
  }
}

export function prettyArgs(args: Record<string, any>): string {
  try {
    return JSON.stringify(args, null, 2);
  } catch {
    return String(args);
  }
}

export function modelLabel(model?: { provider?: string; id?: string; name?: string } | null): string {
  if (!model) return "";
  return model.name || model.id || model.provider || "";
}

export function contentText(content: unknown, maxLength?: number): string {
  let text = "";
  if (typeof content === "string") text = content;
  else if (Array.isArray(content)) {
    text = content
      .map((block: any) => {
        if (!block || typeof block !== "object") return "";
        if (block.type === "text") return block.text || "";
        if (block.type === "image") return "[imagem]";
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  if (maxLength && text.length > maxLength) return text.slice(0, maxLength) + "…";
  return text;
}
