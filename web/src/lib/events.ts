import type { AgentMessage, ContentBlock, SessionDetail, ToolCallBlock, ToolRun } from "../types";

function keyOf(message: AgentMessage): string {
  if (message.role === "toolResult" && message.toolCallId) return `toolResult:${message.toolCallId}`;
  return `${message.role}:${message.timestamp}`;
}

function findLastIndex<T>(list: T[], predicate: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) {
    if (predicate(list[i])) return i;
  }
  return -1;
}

function upsertMessage(list: AgentMessage[], message: AgentMessage): AgentMessage[] {
  if (!message || typeof message !== "object") return list;
  if (message.role === "system") return list;
  const key = keyOf(message);
  const idx = list.findIndex((item) => item && keyOf(item) === key);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = message;
    return next;
  }
  if (message.role === "assistant" && message.stopReason !== "pending") {
    const streamingIdx = findLastIndex(list, (item) => item.role === "assistant" && (item._streaming || item.stopReason === "pending"));
    if (streamingIdx >= 0) {
      const next = list.slice();
      next[streamingIdx] = message;
      return next;
    }
  }
  return [...list, message];
}

function findStreamingAssistant(list: AgentMessage[]): number {
  let idx = findLastIndex(list, (item) => item.role === "assistant" && (item._streaming || item.stopReason === "pending"));
  if (idx >= 0) return idx;
  // No pending marker: if the last message is an assistant one, update it.
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].role === "assistant") return i;
    if (list[i].role === "user") break;
  }
  return -1;
}

function applyAssistantDelta(detail: SessionDetail, event: any): SessionDetail {
  const ame = event.assistantMessageEvent;
  if (!ame || !ame.type) return detail;
  const messages = detail.messages;
  let idx = findStreamingAssistant(messages);
  let base: AgentMessage;
  let nextMessages = messages;
  if (idx < 0) {
    base = {
      role: "assistant",
      content: [],
      timestamp: Date.now(),
      stopReason: "pending",
      _streaming: true,
    };
    nextMessages = [...messages, base];
    idx = nextMessages.length - 1;
  } else {
    base = messages[idx];
  }
  const content: ContentBlock[] = Array.isArray(base.content) ? [...base.content] : [];
  const ci = typeof ame.contentIndex === "number" ? ame.contentIndex : 0;

  switch (ame.type) {
    case "text_start": {
      const existing = content[ci];
      content[ci] = {
        type: "text",
        text: existing?.type === "text" ? existing.text : (ame.block?.text ?? ""),
      };
      break;
    }
    case "text_delta": {
      const existing = content[ci];
      const prev = existing?.type === "text" ? existing.text : "";
      content[ci] = { type: "text", text: prev + (ame.delta || "") };
      break;
    }
    case "text_end": {
      const existing = content[ci];
      const fallback = existing?.type === "text" ? existing.text : "";
      content[ci] = { type: "text", text: typeof ame.content === "string" ? ame.content : fallback };
      break;
    }
    case "thinking_start": {
      const existing = content[ci];
      content[ci] = {
        type: "thinking",
        thinking: existing?.type === "thinking" ? existing.thinking : (ame.block?.thinking ?? ""),
        redacted: ame.block?.redacted,
      };
      break;
    }
    case "thinking_delta": {
      const existing = content[ci];
      const prev = existing?.type === "thinking" ? existing.thinking : "";
      content[ci] = { ...(existing?.type === "thinking" ? existing : {}), type: "thinking", thinking: prev + (ame.delta || "") };
      break;
    }
    case "thinking_end": {
      const existing = content[ci];
      const fallback = existing?.type === "thinking" ? existing.thinking : "";
      content[ci] = {
        type: "thinking",
        thinking: typeof ame.content === "string" ? ame.content : fallback,
        redacted: ame.block?.redacted ?? (existing?.type === "thinking" ? existing.redacted : undefined),
      };
      break;
    }
    case "toolcall_start": {
      const block = ame.block || {};
      const existing = content[ci];
      const toolCall: ToolCallBlock = {
        type: "toolCall",
        id: block.id ?? (existing?.type === "toolCall" ? existing.id : undefined),
        name: block.name ?? (existing?.type === "toolCall" ? existing.name : undefined),
        arguments: block.arguments ?? (existing?.type === "toolCall" ? existing.arguments : {}),
        _partialArgs: existing?.type === "toolCall" ? existing._partialArgs : "",
      };
      content[ci] = toolCall;
      break;
    }
    case "toolcall_delta": {
      const existing = content[ci];
      if (existing?.type === "toolCall") {
        const raw = (existing._partialArgs || "") + (ame.delta || "");
        let args = existing.arguments;
        try {
          args = JSON.parse(raw);
        } catch {
          /* still streaming JSON */
        }
        content[ci] = { ...existing, _partialArgs: raw, arguments: args };
      }
      break;
    }
    case "toolcall_end": {
      const tc = ame.toolCall || {};
      content[ci] = {
        type: "toolCall",
        id: tc.id,
        name: tc.name,
        arguments: tc.arguments ?? tc.args ?? {},
      };
      break;
    }
    default:
      break;
  }

  const updated: AgentMessage = { ...base, content, _streaming: true, stopReason: "pending" };
  nextMessages = nextMessages.slice();
  nextMessages[idx] = updated;
  return { ...detail, messages: nextMessages };
}

export function applyEvent(detail: SessionDetail, event: any): SessionDetail {
  if (!event || typeof event !== "object") return detail;
  switch (event.type) {
    case "message_start": {
      const message = event.message as AgentMessage;
      if (!message || message.role === "system") return detail;
      const normalized: AgentMessage =
        message.role === "assistant" && message.stopReason === "pending"
          ? { ...message, _streaming: true }
          : message;
      return { ...detail, messages: upsertMessage(detail.messages, normalized) };
    }
    case "message_update":
      return applyAssistantDelta(detail, event);
    case "message_end": {
      const message = event.message as AgentMessage;
      if (!message || message.role === "system") return detail;
      const clean = { ...message };
      delete (clean as any)._streaming;
      return { ...detail, messages: upsertMessage(detail.messages, clean) };
    }
    case "tool_execution_start": {
      const toolRuns = { ...(detail.toolRuns || {}) } as Record<string, ToolRun>;
      toolRuns[event.toolCallId] = {
        status: "running",
        output: toolRuns[event.toolCallId]?.output || "",
      };
      return { ...detail, toolRuns };
    }
    case "tool_execution_update": {
      const toolRuns = { ...(detail.toolRuns || {}) } as Record<string, ToolRun>;
      const prevRun = toolRuns[event.toolCallId];
      toolRuns[event.toolCallId] = {
        status: "running",
        output: event.output ?? prevRun?.output ?? "",
      };
      return { ...detail, toolRuns };
    }
    case "tool_execution_end": {
      const toolRuns = { ...(detail.toolRuns || {}) } as Record<string, ToolRun>;
      const prevRun = toolRuns[event.toolCallId];
      toolRuns[event.toolCallId] = {
        status: event.isError ? "error" : "done",
        output: event.output || prevRun?.output || "",
        durationMs: event.durationMs,
        isError: Boolean(event.isError),
      };
      return { ...detail, toolRuns };
    }
    case "agent_start":
      return { ...detail, status: "running" };
    case "agent_settled":
      return { ...detail, status: detail.uiPrompt ? "waiting" : "idle" };
    case "ui_prompt_start":
      return {
        ...detail,
        status: "waiting",
        uiPrompt: { kind: event.kind || "custom", title: event.title },
      };
    case "ui_prompt_end":
      return {
        ...detail,
        status: detail.status === "waiting" ? "running" : detail.status,
        uiPrompt: null,
      };
    case "ui_dialog": {
      const dialog = event.dialog || {};
      return {
        ...detail,
        status: "waiting",
        uiPrompt: {
          kind: dialog.kind || "custom",
          title: dialog.title,
          requestId: dialog.requestId,
          message: dialog.message,
          options: dialog.options,
          placeholder: dialog.placeholder,
          prefill: dialog.prefill,
          timeout: dialog.timeout,
        },
      };
    }
    case "ui_dialog_closed":
      if (detail.uiPrompt?.requestId && detail.uiPrompt.requestId !== event.requestId) return detail;
      return {
        ...detail,
        status: detail.status === "waiting" ? "running" : detail.status,
        uiPrompt: null,
      };
    case "session_info_changed":
      return { ...detail, name: event.name || undefined };
    case "model_select":
      if (event.model) return { ...detail, model: event.model };
      return detail;
    case "thinking_level_select":
      return { ...detail, thinkingLevel: event.level };
    case "session_compact": {
      const messages: AgentMessage[] = [
        ...detail.messages,
        {
          role: "compactionSummary",
          content: "Contexto compactado",
          summary: "Contexto compactado",
          timestamp: Date.now(),
          customType: event.reason || "compaction",
        },
      ];
      return { ...detail, messages };
    }
    case "session_compact_failed": {
      if (!event.errorMessage) return detail;
      const messages: AgentMessage[] = [
        ...detail.messages,
        {
          role: "compactionSummary",
          content: `Falha ao compactar: ${event.errorMessage}`,
          summary: `Falha ao compactar: ${event.errorMessage}`,
          timestamp: Date.now(),
          customType: "compaction_failed",
        },
      ];
      return { ...detail, messages };
    }
    default:
      return detail;
  }
}
