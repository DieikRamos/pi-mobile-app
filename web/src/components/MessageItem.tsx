import { useState } from "react";
import { AlertTriangle, Ban, Check, ChevronDown, ChevronUp, CircleSlash, Copy, Info } from "lucide-react";
import type { AgentMessage, ContentBlock, SessionDetail, ToolCallBlock, ToolRun } from "../types";
import { contentText } from "../lib/format";
import { copyText } from "../lib/clipboard";
import { ImageBlock } from "./ImageBlock";
import { Markdown } from "./Markdown";
import { ThinkingBlock } from "./ThinkingBlock";
import { ToolCard, toolStatus } from "./ToolCard";

function blocksOf(message: AgentMessage): ContentBlock[] {
  if (Array.isArray(message.content)) return message.content as ContentBlock[];
  if (typeof message.content === "string" && message.content) return [{ type: "text", text: message.content }];
  return [];
}

function textsOf(message: AgentMessage): string {
  return blocksOf(message)
    .filter((block): block is Extract<ContentBlock, { type: "text" }> => block.type === "text")
    .map((block) => block.text || "")
    .join("\n\n")
    .trim();
}

function CopyMessageButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;
  const onCopy = async () => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button
      type="button"
      className="msg-copy-btn"
      onClick={() => void onCopy()}
      aria-label={copied ? "Message copied" : "Copy message"}
      title={copied ? "Copied" : "Copy message"}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

export function UserMessage({ message }: { message: AgentMessage }) {
  const blocks = blocksOf(message);
  const texts = blocks.filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text");
  const images = blocks.filter((b): b is Extract<ContentBlock, { type: "image" }> => b.type === "image");
  return (
    <div className="msg-user">
      <div className="msg-meta">
        <span className="msg-role">You</span>
        <CopyMessageButton text={textsOf(message)} />
      </div>
      <div className="bubble">
        {images.map((block, index) => (
          <ImageBlock key={index} block={block} />
        ))}
        {texts.map((block, index) => (
          <div key={index} className="bubble-text">
            <Markdown text={block.text} />
          </div>
        ))}
      </div>
    </div>
  );
}

type ToolEntry = {
  key: string;
  block: ToolCallBlock;
  resultMessage?: AgentMessage;
  run?: ToolRun;
  status: ReturnType<typeof toolStatus>;
};

function ToolTimeline({ entries }: { entries: ToolEntry[] }) {
  const [collapsed, setCollapsed] = useState(false);
  const canCollapse = entries.length > 1 && entries.every((entry) => entry.status !== "running");
  return (
    <div className={`tool-group ${entries.length > 1 ? "multi" : ""} ${collapsed ? "collapsed" : ""}`}>
      {!collapsed && (
        <div className="tool-group-items">
          {entries.map((entry) => (
            <ToolCard
              key={entry.key}
              block={entry.block}
              resultMessage={entry.resultMessage}
              run={entry.run}
            />
          ))}
        </div>
      )}
      {canCollapse && (
        <button
          type="button"
          className="tool-group-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          <span>{collapsed ? `Show ${entries.length} tool calls` : "Collapse tool calls"}</span>
        </button>
      )}
    </div>
  );
}

export function AssistantMessage({
  message,
  toolResults,
  toolRuns,
}: {
  message: AgentMessage;
  toolResults: Map<string, AgentMessage>;
  toolRuns: Record<string, ToolRun>;
}) {
  const blocks = blocksOf(message);
  const streaming = Boolean(message._streaming) || message.stopReason === "pending";
  const lastIndex = blocks.length - 1;
  const hasText = blocks.some((b) => b.type === "text" && b.text.trim().length > 0);

  const rendered: React.ReactNode[] = [];
  let toolEntries: ToolEntry[] = [];
  let toolGroupKey = 0;

  const flushTools = () => {
    if (toolEntries.length === 0) return;
    rendered.push(<ToolTimeline key={`tools-${toolGroupKey++}`} entries={toolEntries} />);
    toolEntries = [];
  };

  blocks.forEach((block, index) => {
    if (block.type === "toolCall") {
      const id = block.id || "";
      const resultMessage = id ? toolResults.get(id) : undefined;
      const run = id ? toolRuns[id] : undefined;
      toolEntries.push({
        key: block.id || String(index),
        block,
        resultMessage,
        run,
        status: toolStatus(block, resultMessage, run),
      });
      return;
    }
    flushTools();
    if (block.type === "thinking") {
      const active = streaming && index === lastIndex;
      rendered.push(
        <ThinkingBlock key={index} text={block.thinking || ""} active={active} redacted={block.redacted} />,
      );
      return;
    }
    if (block.type === "text") {
      const text = block.text || "";
      if (!text.trim() && !streaming) return;
      if (!text && streaming) return;
      const isLast = index === lastIndex;
      rendered.push(
        <div key={index} className="md-wrap">
          <Markdown text={text} />
          {streaming && isLast && <span className="caret" />}
        </div>,
      );
      return;
    }
    if (block.type === "image") {
      rendered.push(<ImageBlock key={index} block={block} />);
    }
  });
  flushTools();

  return (
    <div className="msg-assistant">
      <div className="msg-meta">
        <span className="msg-role">Pi</span>
        <CopyMessageButton text={textsOf(message)} />
      </div>
      <div className="assistant-body">
        {rendered}

        {message.stopReason === "error" && (
          <div className="msg-error">
            <AlertTriangle size={15} />
            <span>{message.errorMessage || "Error generating the response."}</span>
          </div>
        )}
        {message.stopReason === "aborted" && (
          <div className="msg-aborted">
            <Ban size={12} /> aborted
          </div>
        )}
        {streaming && !hasText && blocks.length === 0 && (
          <div className="typing-dots" aria-label="generating response">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>
    </div>
  );
}

export function ToolResultFallback({ message }: { message: AgentMessage }) {
  return (
    <div className="msg-assistant">
      <div className="msg-meta">
        <span className="msg-role">Pi</span>
      </div>
      <div className="assistant-body">
        <ToolCard
          block={{ type: "toolCall", id: message.toolCallId, name: message.toolName, arguments: {} }}
          resultMessage={message}
        />
      </div>
    </div>
  );
}

export function CustomMessage({ message }: { message: AgentMessage }) {
  const blocks = blocksOf(message);
  const images = blocks.filter((b): b is Extract<ContentBlock, { type: "image" }> => b.type === "image");
  const text = blocks
    .filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text || "")
    .join("\n");
  if (!text.trim() && images.length === 0) return null;
  return (
    <div className="custom-card">
      <div className="custom-label">
        <Info size={12} /> {message.customType || "pi"}
      </div>
      {images.length > 0 && (
        <div className="custom-images">
          {images.map((block, index) => (
            <ImageBlock key={index} block={block} />
          ))}
        </div>
      )}
      {text.trim() && <Markdown text={text} />}
    </div>
  );
}

export function SummaryDivider({ message }: { message: AgentMessage }) {
  const summary = message.summary || contentText(message.content) || "";
  const isCompaction = message.role === "compactionSummary";
  const label =
    isCompaction && summary && summary !== "Context compacted"
      ? summary
      : isCompaction
        ? "Context compacted"
        : "Branch summary";
  return (
    <div className="summary-divider">
      <span className="summary-line" />
      <span className="summary-chip">
        <CircleSlash size={11} /> {label.length > 80 ? label.slice(0, 80) + "…" : label}
      </span>
      <span className="summary-line" />
    </div>
  );
}

export function renderMessage(
  message: AgentMessage,
  index: number,
  toolResults: Map<string, AgentMessage>,
  toolRuns: Record<string, ToolRun>,
) {
  const key = message.role === "toolResult" ? `tr:${message.toolCallId}` : `${message.role}:${message.timestamp}:${index}`;
  switch (message.role) {
    case "user":
      return <UserMessage key={key} message={message} />;
    case "assistant":
      return <AssistantMessage key={key} message={message} toolResults={toolResults} toolRuns={toolRuns} />;
    case "toolResult":
      return <ToolResultFallback key={key} message={message} />;
    case "custom":
      return <CustomMessage key={key} message={message} />;
    case "compactionSummary":
    case "branchSummary":
      return <SummaryDivider key={key} message={message} />;
    default:
      return null;
  }
}

export function collectToolState(detail: SessionDetail) {
  const toolCalls = new Set<string>();
  const toolResults = new Map<string, AgentMessage>();
  for (const message of detail.messages) {
    if (message.role === "assistant" && Array.isArray(message.content)) {
      for (const block of message.content as ContentBlock[]) {
        if (block && block.type === "toolCall" && block.id) toolCalls.add(block.id);
      }
    }
    if (message.role === "toolResult" && message.toolCallId) {
      toolResults.set(message.toolCallId, message);
    }
  }
  return { toolCalls, toolResults };
}
