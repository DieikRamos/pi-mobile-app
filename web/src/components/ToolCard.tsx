import { useState } from "react";
import { Check, ChevronDown, Clock, Copy, Loader2, X } from "lucide-react";
import type { AgentMessage, ContentBlock, ToolCallBlock, ToolRun } from "../types";
import { formatDuration, prettyArgs, stripAnsi, toolArgs, toolSummary } from "../lib/format";
import { copyText } from "../lib/clipboard";
import { ImageBlock } from "./ImageBlock";
import { LinkifiedText } from "./LinkifiedText";

export function actionLabel(name: string): string {
  switch (name) {
    case "bash":
    case "powershell":
      return "Execute";
    case "read":
      return "Read";
    case "write":
      return "Write";
    case "edit":
      return "Edit";
    case "grep":
    case "web_search":
      return "Search";
    case "find":
      return "Find";
    case "ls":
      return "List";
    case "fetch_content":
    case "web_fetch":
      return "Fetch";
    case "codemode":
      return "Code";
    case "subagent":
    case "agent":
    case "task":
      return "Agent";
    default:
      return name.charAt(0).toUpperCase() + name.slice(1);
  }
}

export function toolStatus(
  block: ToolCallBlock,
  resultMessage: AgentMessage | undefined,
  run: ToolRun | undefined,
): "running" | "done" | "error" | "pending" {
  if (run?.status === "running") return "running";
  if (resultMessage) return resultMessage.isError ? "error" : "done";
  if (run) return run.status === "error" ? "error" : "done";
  return block.id ? "pending" : "running";
}

export function ToolCard({
  block,
  resultMessage,
  run,
}: {
  block: ToolCallBlock;
  resultMessage?: AgentMessage;
  run?: ToolRun;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"args" | "output" | null>(null);
  const name = block.name || "tool";
  const action = actionLabel(name);
  const showRawName = action.toLowerCase() !== name.toLowerCase();
  const args = toolArgs(block);
  const summary = toolSummary(name, args);
  const status = toolStatus(block, resultMessage, run);
  const resultContent = resultMessage?.content;
  const resultBlocks: ContentBlock[] = Array.isArray(resultContent)
    ? (resultContent as ContentBlock[])
    : typeof resultContent === "string" && resultContent
      ? [{ type: "text", text: resultContent }]
      : [];
  const resultImages = resultBlocks.filter(
    (item): item is Extract<ContentBlock, { type: "image" }> => item?.type === "image",
  );
  const resultText = resultMessage
    ? stripAnsi(
        typeof resultContent === "string"
          ? resultContent
          : resultBlocks
              .filter((item): item is Extract<ContentBlock, { type: "text" }> => item?.type === "text")
              .map((item) => item.text || "")
              .join("\n"),
      )
    : "";
  const output = resultText || stripAnsi(run?.output || "");
  const duration = formatDuration(run?.durationMs);
  const argsText = Object.keys(args).length > 0 ? prettyArgs(args) : "";
  const hasDetails = Boolean(argsText || output || resultImages.length || block._partialArgs);

  const showPreview = name === "bash" || name === "powershell" || name === "codemode";
  const lastLine = (() => {
    if (!output) return "";
    const lines = output.trimEnd().split("\n");
    return (lines[lines.length - 1] || "").replace(/\s+/g, " ").trim();
  })();

  const statusLabel =
    status === "running"
      ? "running"
      : status === "done"
        ? "completed"
        : status === "error"
          ? "failed"
          : "waiting";

  const copySection = async (kind: "args" | "output") => {
    const value = kind === "args" ? argsText : output;
    if (!value) return;
    const ok = await copyText(value);
    if (!ok) return;
    setCopied(kind);
    window.setTimeout(() => setCopied(null), 1400);
  };

  return (
    <div className={`tool tool-${status} ${open ? "open" : ""}`}>
      <button
        type="button"
        className="tool-head"
        onClick={() => hasDetails && setOpen((value) => !value)}
        aria-expanded={open}
        title={`${name} — ${statusLabel}`}
      >
        <span className={`tool-icon tool-icon-${status}`} aria-hidden="true">
          {status === "running" && <Loader2 size={13} className="spin" />}
          {status === "done" && <Check size={14} />}
          {status === "error" && <X size={14} />}
          {status === "pending" && <Clock size={13} />}
        </span>
        <span className="tool-heading">
          <span className="tool-name">{action}</span>
          {showRawName && <span className="tool-raw">{name}</span>}
          {summary && <span className="tool-summary">{summary}</span>}
          <span className="sr-only"> — {statusLabel}</span>
        </span>
        <span className="tool-side">
          {duration && status !== "running" && <span className="tool-duration">{duration}</span>}
          {hasDetails && <ChevronDown size={14} className={`tool-chev ${open ? "open" : ""}`} aria-hidden="true" />}
        </span>
      </button>

      {!open && showPreview && lastLine && status !== "error" && <div className="tool-preview">{lastLine}</div>}
      {!open && showPreview && status === "running" && !lastLine && !resultImages.length && (
        <div className="tool-preview muted">running…</div>
      )}

      {resultImages.length > 0 && (
        <div className="tool-images" aria-label="Result images">
          {resultImages.map((image, index) => (
            <ImageBlock key={index} block={image} className="tool-image" alt={`image ${index + 1}`} />
          ))}
        </div>
      )}

      {open && (
        <div className="tool-body">
          {argsText && (
            <div className="tool-section">
              <div className="tool-section-head">
                <div className="tool-label">Arguments</div>
                <button type="button" className="copy-btn" onClick={() => void copySection("args")}>
                  <Copy size={11} /> {copied === "args" ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="tool-pre">{argsText}</pre>
            </div>
          )}
          {(output || ((status === "running" || status === "error") && resultImages.length === 0)) && (
            <div className="tool-section">
              <div className="tool-section-head">
                <div className="tool-label">{status === "running" ? "Output (live)" : "Output"}</div>
                {output && (
                  <button type="button" className="copy-btn" onClick={() => void copySection("output")}>
                    <Copy size={11} /> {copied === "output" ? "Copied" : "Copy output"}
                  </button>
                )}
              </div>
              <pre className="tool-pre tool-output">
                {output ? <LinkifiedText text={output} /> : status === "running" ? "…" : "(no output)"}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
