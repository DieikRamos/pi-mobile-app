import { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquareReply, Quote, SendHorizontal, X } from "lucide-react";

export function SelectionToolbar({
  top,
  left,
  onQuote,
  onReply,
}: {
  top: number;
  left: number;
  onQuote: () => void;
  onReply: () => void;
}) {
  return (
    <div
      className="selection-toolbar"
      role="toolbar"
      aria-label="Selected text actions"
      style={{ top: `${top}px`, left: `${left}px` }}
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => event.preventDefault()}
    >
      <button
        type="button"
        className="selection-action accent"
        onClick={onReply}
        aria-label="Reply to selected text"
        title="Open a reply box here"
      >
        <MessageSquareReply size={14} aria-hidden="true" />
        <span>Reply</span>
      </button>
      <span className="selection-divider" aria-hidden="true" />
      <button
        type="button"
        className="selection-action"
        onClick={onQuote}
        aria-label="Quote selected text in the prompt"
        title="Quote in the prompt below"
      >
        <Quote size={14} aria-hidden="true" />
        <span>Quote</span>
      </button>
    </div>
  );
}

export function InlineReplyBox({
  quote,
  label,
  onCancel,
  onSend,
}: {
  quote: string;
  label: string;
  onCancel: () => void;
  onSend: (text: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const submit = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setError(null);
    const result = await onSend(value);
    setSending(false);
    if (!result.ok) {
      setError(result.error || "Could not send the reply.");
      return;
    }
    setText("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!sending) onCancel();
      return;
    }
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (coarse) return;
    event.preventDefault();
    void submit();
  };

  return (
    <section className="inline-reply" aria-label="Reply to selected text">
      <div className="inline-reply-quote">
        <div className="inline-reply-label">
          <Quote size={12} aria-hidden="true" /> Quoted {label}
        </div>
        <blockquote>{quote}</blockquote>
      </div>
      <textarea
        ref={inputRef}
        className="inline-reply-input"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Write a reply to this excerpt…"
        aria-label="Reply to the quoted text"
        rows={2}
        disabled={sending}
      />
      {error && (
        <div className="inline-reply-error" role="alert">
          {error}
        </div>
      )}
      <div className="inline-reply-actions">
        <span className="inline-reply-hint">Sends with the quoted excerpt</span>
        <button
          type="button"
          className="ghost-btn inline-reply-cancel"
          onClick={onCancel}
          disabled={sending}
        >
          <X size={13} aria-hidden="true" /> Cancel
        </button>
        <button
          type="button"
          className="primary-btn inline-reply-send"
          onClick={() => void submit()}
          disabled={!text.trim() || sending}
        >
          {sending ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <SendHorizontal size={14} aria-hidden="true" />}
          Send reply
        </button>
      </div>
    </section>
  );
}
