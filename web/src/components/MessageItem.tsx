import { AlertTriangle, Ban, CircleSlash, Info } from "lucide-react";
import type { AgentMessage, ContentBlock, SessionDetail, ToolRun } from "../types";
import { contentText } from "../lib/format";
import { ImageBlock } from "./ImageBlock";
import { Markdown } from "./Markdown";
import { ThinkingBlock } from "./ThinkingBlock";
import { ToolCard } from "./ToolCard";

function blocksOf(message: AgentMessage): ContentBlock[] {
  if (Array.isArray(message.content)) return message.content as ContentBlock[];
  if (typeof message.content === "string" && message.content) return [{ type: "text", text: message.content }];
  return [];
}

export function UserMessage({ message }: { message: AgentMessage }) {
  const blocks = blocksOf(message);
  const texts = blocks.filter((b): b is Extract<ContentBlock, { type: "text" }> => b.type === "text");
  const images = blocks.filter((b): b is Extract<ContentBlock, { type: "image" }> => b.type === "image");
  return (
    <div className="msg-user">
      <div className="msg-role">You</div>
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
  let toolGroup: React.ReactNode[] = [];
  let toolGroupKey = 0;

  const flushTools = () => {
    if (toolGroup.length === 0) return;
    rendered.push(
      <div className="tool-group" key={`tools-${toolGroupKey++}`}>
        {toolGroup}
      </div>,
    );
    toolGroup = [];
  };

  blocks.forEach((block, index) => {
    if (block.type === "toolCall") {
      const id = block.id || "";
      toolGroup.push(
        <ToolCard
          key={block.id || index}
          block={block}
          resultMessage={id ? toolResults.get(id) : undefined}
          run={id ? toolRuns[id] : undefined}
        />,
      );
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
      <div className="msg-role">Pi</div>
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
      <div className="msg-role">Pi</div>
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
