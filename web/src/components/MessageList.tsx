import { Fragment, useEffect, useRef, useState } from "react";
import { Hand, Loader2 } from "lucide-react";
import type { SessionDetail } from "../types";
import { formatElapsed } from "../lib/format";
import { collectToolState, renderMessage } from "./MessageItem";
import { LogoGlyph, LogoMark } from "./Logo";
import { InlineReplyBox } from "./SelectionQuote";

export type InlineReplyTarget = {
  messageIndex: number;
  quote: string;
  label: string;
  onCancel: () => void;
  onSend: (text: string) => Promise<{ ok: boolean; error?: string }>;
};

function WorkingIndicator({ status, startedAt }: { status: "running" | "waiting"; startedAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="working">
      <div className="assistant-avatar active">
        <LogoGlyph size={14} />
      </div>
      <div className="working-body">
        <Loader2 size={14} className="spin working-spin" />
        <span>{status === "waiting" ? "waiting for your input" : "pi is working"}</span>
        <span className="working-elapsed">{formatElapsed(Math.max(0, now - startedAt))}</span>
      </div>
    </div>
  );
}

export function MessageList({
  detail,
  inlineReply = null,
}: {
  detail: SessionDetail;
  inlineReply?: InlineReplyTarget | null;
}) {
  const { toolCalls, toolResults } = collectToolState(detail);
  const toolRuns = detail.toolRuns || {};
  const runningStartRef = useRef<number>(Date.now());
  const wasRunningRef = useRef(false);

  if (detail.status === "running" && !wasRunningRef.current) {
    runningStartRef.current = Date.now();
  }
  wasRunningRef.current = detail.status === "running";

  const visible = detail.messages.filter((message) => {
    if (!message || message.role === "system") return false;
    if (message.role === "toolResult" && message.toolCallId && toolCalls.has(message.toolCallId)) return false;
    return true;
  });

  if (visible.length === 0) {
    return (
      <div className="chat-empty">
        <div className="chat-empty-mark">
          <LogoMark size={40} />
        </div>
        <h2>Session ready</h2>
        <p>Send the first message to get pi started.</p>
      </div>
    );
  }

  return (
    <>
      {visible.map((message, index) => {
        const reply = inlineReply && inlineReply.messageIndex === index ? inlineReply : null;
        return (
          <Fragment key={`msg-row-${index}-${message.timestamp ?? ""}`}>
            <div className="msg-row" data-message-index={index} data-message-role={message.role}>
              {renderMessage(message, index, toolResults, toolRuns)}
            </div>
            {reply && (
              <InlineReplyBox
                quote={reply.quote}
                label={reply.label}
                onCancel={reply.onCancel}
                onSend={reply.onSend}
              />
            )}
          </Fragment>
        );
      })}

      {detail.status === "waiting" && detail.uiPrompt && !detail.uiPrompt.requestId && (
        <div className="notice notice-waiting">
          <Hand size={16} />
          <div>
            <strong>Pi needs you in the terminal</strong>
            <div className="notice-sub">
              {detail.uiPrompt.kind}
              {detail.uiPrompt.title ? ` · ${detail.uiPrompt.title}` : ""}
            </div>
          </div>
        </div>
      )}

      {detail.status === "running" && <WorkingIndicator status={detail.status} startedAt={runningStartRef.current} />}
    </>
  );
}
