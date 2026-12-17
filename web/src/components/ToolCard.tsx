import { useState } from "react";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  FilePen,
  FilePlus2,
  FileText,
  Folder,
  FolderSearch,
  Globe,
  Loader2,
  Search,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import type { AgentMessage, ContentBlock, ToolCallBlock, ToolRun } from "../types";
import { formatDuration, prettyArgs, stripAnsi, toolArgs, toolSummary } from "../lib/format";
import { ImageBlock } from "./ImageBlock";
import { LinkifiedText } from "./LinkifiedText";

function ToolIcon({ name }: { name: string }) {
  const props = { size: 16, strokeWidth: 2 };
  switch (name) {
    case "bash":
    case "powershell":
      return <Terminal {...props} />;
    case "read":
      return <FileText {...props} />;
    case "write":
      return <FilePlus2 {...props} />;
    case "edit":
      return <FilePen {...props} />;
    case "grep":
      return <Search {...props} />;
    case "find":
      return <FolderSearch {...props} />;
    case "ls":
      return <Folder {...props} />;
    case "web_search":
    case "fetch_content":
    case "web_fetch":
      return <Globe {...props} />;
    case "codemode":
      return <Code2 {...props} />;
    case "subagent":
    case "agent":
    case "task":
      return <Bot {...props} />;
    default:
      return <Wrench {...props} />;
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
  const name = block.name || "tool";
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
  const hasDetails = Boolean(Object.keys(args).length || output || resultImages.length || block._partialArgs);

  const showPreview = name === "bash" || name === "powershell" || name === "codemode";
  const lastLine = (() => {
    if (!output) return "";
    const lines = output.trimEnd().split("\n");
    return (lines[lines.length - 1] || "").replace(/\s+/g, " ").trim();
  })();

  return (
    <div className={`tool tool-${status} ${open ? "open" : ""}`}>
      <button
        type="button"
        className="tool-head"
        onClick={() => hasDetails && setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="tool-icon">
          <ToolIcon name={name} />
        </span>
        <span className="tool-heading">
          <span className="tool-name">{name}</span>
          {summary && <span className="tool-summary">{summary}</span>}
        </span>
        <span className="tool-side">
          {duration && status !== "running" && <span className="tool-duration">{duration}</span>}
          {status === "running" && <Loader2 size={15} className="spin tool-spin" />}
          {status === "done" && <CheckCircle2 size={15} className="tool-ok" />}
          {status === "error" && <XCircle size={15} className="tool-fail" />}
          {status === "pending" && <Clock size={14} className="tool-pending" />}
          {hasDetails && <ChevronDown size={14} className={`tool-chev ${open ? "open" : ""}`} />}
        </span>
      </button>

      {!open && showPreview && lastLine && status !== "error" && <div className="tool-preview">{lastLine}</div>}
      {!open && showPreview && status === "running" && !lastLine && !resultImages.length && (
        <div className="tool-preview muted">executando…</div>
      )}

      {resultImages.length > 0 && (
        <div className="tool-images" aria-label="Imagens do resultado">
          {resultImages.map((image, index) => (
            <ImageBlock key={index} block={image} className="tool-image" alt={`imagem ${index + 1}`} />
          ))}
        </div>
      )}

      {open && (
        <div className="tool-body">
          {Object.keys(args).length > 0 && (
            <div className="tool-section">
              <div className="tool-label">Argumentos</div>
              <pre className="tool-pre">{prettyArgs(args)}</pre>
            </div>
          )}
          {(output || ((status === "running" || status === "error") && resultImages.length === 0)) && (
            <div className="tool-section">
              <div className="tool-label">{status === "running" ? "Saída (ao vivo)" : "Saída"}</div>
              <pre className="tool-pre tool-output">
                {output ? <LinkifiedText text={output} /> : status === "running" ? "…" : "(sem saída)"}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
