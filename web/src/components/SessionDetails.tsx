import { useEffect, useMemo } from "react";
import {
  Activity,
  Brain,
  Check,
  Clock,
  Cpu,
  FileText,
  Loader2,
  MessageSquare,
  Monitor,
  Terminal,
  X,
} from "lucide-react";
import type { AgentMessage, ContentBlock, SessionDetail, SessionSummary, ToolCallBlock } from "../types";
import { baseName, formatDuration, formatElapsed, homeShorten, modelLabel, relativeTime, toolArgs, toolSummary } from "../lib/format";
import { actionLabel, toolStatus } from "./ToolCard";
import { sessionTitle } from "./SessionList";

type DetailsData = {
  files: Array<{ path: string; actions: string[] }>;
  tools: Array<{ key: string; action: string; name: string; summary: string; status: string; duration: string }>;
  tokens: { input: number; output: number; total: number } | null;
};

function collectDetails(detail: SessionDetail | null): DetailsData {
  const files = new Map<string, Set<string>>();
  const tools: DetailsData["tools"] = [];
  let input = 0;
  let output = 0;
  let total = 0;
  let hasUsage = false;

  if (!detail) return { files: [], tools, tokens: null };

  const results = new Map<string, AgentMessage>();
  for (const message of detail.messages) {
    if (message.role === "toolResult" && message.toolCallId) results.set(message.toolCallId, message);
    if (message.role === "assistant" && message.usage) {
      const usage = message.usage;
      const inTokens = Number(usage.input) || 0;
      const outTokens = Number(usage.output) || 0;
      const totalTokens = Number(usage.totalTokens) || inTokens + outTokens;
      if (inTokens || outTokens || totalTokens) {
        hasUsage = true;
        input += inTokens;
        output += outTokens;
        total += totalTokens;
      }
    }
  }

  const toolRuns = detail.toolRuns || {};
  for (const message of detail.messages) {
    if (message.role !== "assistant" || !Array.isArray(message.content)) continue;
    for (const block of message.content as ContentBlock[]) {
      if (!block || block.type !== "toolCall") continue;
      const call = block as ToolCallBlock;
      const id = call.id || "";
      const resultMessage = id ? results.get(id) : undefined;
      const run = id ? toolRuns[id] : undefined;
      const name = call.name || "tool";
      const args = toolArgs(call);
      const status = toolStatus(call, resultMessage, run);
      tools.push({
        key: `${id || name}:${tools.length}`,
        action: actionLabel(name),
        name,
        summary: toolSummary(name, args),
        status,
        duration: status === "running" ? "" : formatDuration(run?.durationMs),
      });
      if (name === "read" || name === "write" || name === "edit") {
        const raw = args.path ?? args.file_path ?? args.filePath;
        if (typeof raw === "string" && raw.trim()) {
          const filePath = raw.trim();
          const set = files.get(filePath) || new Set<string>();
          set.add(actionLabel(name));
          files.set(filePath, set);
        }
      }
    }
  }

  return {
    files: [...files.entries()].map(([path, actions]) => ({ path, actions: [...actions] })),
    tools: tools.slice(-6).reverse(),
    tokens: hasUsage ? { input, output, total } : null,
  };
}

export function SessionDetailsContent({
  detail,
  summary,
  online,
}: {
  detail: SessionDetail | null;
  summary: SessionSummary | null;
  online: boolean;
}) {
  const data = useMemo(() => collectDetails(detail), [detail]);
  if (!summary) {
    return (
      <div className="details-empty">
        <Loader2 size={16} className="spin" /> Loading session details…
      </div>
    );
  }

  const title = sessionTitle(summary);
  const cwd = summary.cwd || "";
  const project = baseName(cwd);
  const model = modelLabel(summary.model);
  const provider = summary.model?.provider;
  const modelId = summary.model?.id;
  const status = !online
    ? "Reconnecting"
    : summary.sleeping
      ? "Sleeping"
      : summary.status === "running"
        ? "Running"
        : summary.status === "waiting"
          ? "Waiting for you"
          : "Ready";
  const duration =
    summary.startedAt && summary.updatedAt && summary.updatedAt >= summary.startedAt
      ? formatElapsed(summary.updatedAt - summary.startedAt)
      : "";
  const kind = summary.managed ? "Hub-managed" : "Terminal";

  return (
    <div className="details-content">
      <section className="details-section">
        <h3 className="details-section-title">Session</h3>
        <dl className="details-list">
          <div className="detail-row">
            <dt>Name</dt>
            <dd>{title}</dd>
          </div>
          <div className="detail-row">
            <dt>Project</dt>
            <dd>{project || "—"}</dd>
          </div>
          {cwd && (
            <div className="detail-path" title={cwd}>
              {homeShorten(cwd)}
            </div>
          )}
          <div className="detail-row">
            <dt>Type</dt>
            <dd className="detail-inline-icon">
              {summary.managed ? <Monitor size={12} /> : <Terminal size={12} />}
              {kind}
            </dd>
          </div>
          <div className="detail-row">
            <dt>Status</dt>
            <dd className={`detail-status status-${summary.sleeping ? "sleeping" : summary.status}`}>
              {status}
            </dd>
          </div>
          {duration && (
            <div className="detail-row">
              <dt className="detail-label-icon">
                <Clock size={12} /> Duration
              </dt>
              <dd>{duration}</dd>
            </div>
          )}
          {summary.updatedAt && (
            <div className="detail-row">
              <dt>Last activity</dt>
              <dd>{relativeTime(summary.updatedAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      {(model || summary.thinkingLevel) && (
        <section className="details-section">
          <h3 className="details-section-title">Agent</h3>
          <dl className="details-list">
            {model && (
              <div className="detail-row">
                <dt className="detail-label-icon">
                  <Cpu size={12} /> Model
                </dt>
                <dd>
                  {model}
                  {(provider || modelId) && (
                    <span className="detail-sub">{[provider, modelId].filter(Boolean).join(" · ")}</span>
                  )}
                </dd>
              </div>
            )}
            {summary.thinkingLevel && (
              <div className="detail-row">
                <dt className="detail-label-icon">
                  <Brain size={12} /> Thinking
                </dt>
                <dd>{summary.thinkingLevel}</dd>
              </div>
            )}
            {summary.messageCount > 0 && (
              <div className="detail-row">
                <dt className="detail-label-icon">
                  <MessageSquare size={12} /> Messages
                </dt>
                <dd>{summary.messageCount.toLocaleString("en-US")}</dd>
              </div>
            )}
            {data.tokens && (
              <div className="detail-row">
                <dt>Token usage</dt>
                <dd>
                  {data.tokens.total.toLocaleString("en-US")} total
                  <span className="detail-sub">
                    {data.tokens.input.toLocaleString("en-US")} in · {data.tokens.output.toLocaleString("en-US")} out
                  </span>
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {data.files.length > 0 && (
        <section className="details-section">
          <h3 className="details-section-title">Files involved</h3>
          <ul className="details-file-list">
            {data.files.map((file) => (
              <li key={file.path} className="details-file-row" title={file.path}>
                <FileText size={13} aria-hidden="true" />
                <span className="details-file-name">{baseName(file.path) || file.path}</span>
                <span className="details-file-actions">{file.actions.join(" · ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.tools.length > 0 && (
        <section className="details-section">
          <h3 className="details-section-title">
            <Activity size={12} /> Recent activity
          </h3>
          <ul className="details-tool-list">
            {data.tools.map((tool) => (
              <li key={tool.key} className="details-tool-row">
                <span className={`details-tool-status status-${tool.status}`} aria-hidden="true">
                  {tool.status === "running" ? (
                    <Loader2 size={12} className="spin" />
                  ) : tool.status === "done" ? (
                    <Check size={13} />
                  ) : tool.status === "error" ? (
                    <X size={13} />
                  ) : (
                    <Clock size={12} />
                  )}
                </span>
                <span className="details-tool-body">
                  <span className="details-tool-name">
                    {tool.action} <span className="details-tool-raw">{tool.name}</span>
                  </span>
                  {tool.summary && <span className="details-tool-summary">{tool.summary}</span>}
                </span>
                {tool.duration && <span className="details-tool-duration">{tool.duration}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function SessionDetailsPanel({
  detail,
  summary,
  online,
  onClose,
}: {
  detail: SessionDetail | null;
  summary: SessionSummary | null;
  online: boolean;
  onClose: () => void;
}) {
  return (
    <aside className="session-details-panel" aria-label="Session details">
      <header className="details-head">
        <div className="details-head-title">Session details</div>
        <button type="button" className="icon-btn details-close" onClick={onClose} aria-label="Close session details">
          <X size={16} />
        </button>
      </header>
      <div className="details-scroll">
        <SessionDetailsContent detail={detail} summary={summary} online={online} />
      </div>
    </aside>
  );
}

export function SessionDetailsSheet({
  open,
  detail,
  summary,
  online,
  onClose,
}: {
  open: boolean;
  detail: SessionDetail | null;
  summary: SessionSummary | null;
  online: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet details-sheet" role="dialog" aria-modal="true" aria-label="Session details">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Session details</h2>
            {summary && <p>{sessionTitle(summary)}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>
        <div className="sheet-body details-sheet-body">
          <SessionDetailsContent detail={detail} summary={summary} online={online} />
        </div>
      </section>
    </div>
  );
}
