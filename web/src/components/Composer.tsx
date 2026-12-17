import { useEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import type { SessionStatus } from "../types";

type SendResult = { ok: boolean; error?: string };

export function Composer({
  status,
  onSend,
  onAbort,
}: {
  status: SessionStatus;
  onSend: (text: string) => Promise<SendResult>;
  onAbort: () => Promise<unknown> | void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const errorTimer = useRef<number | undefined>(undefined);

  const busy = status === "running" || status === "waiting";
  const canSend = text.trim().length > 0 && !sending;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  useEffect(() => {
    return () => {
      if (errorTimer.current) window.clearTimeout(errorTimer.current);
    };
  }, []);

  const showError = (message: string) => {
    setError(message);
    if (errorTimer.current) window.clearTimeout(errorTimer.current);
    errorTimer.current = window.setTimeout(() => setError(null), 4000);
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setError(null);
    setText("");
    const result = await onSend(value);
    setSending(false);
    if (!result.ok) {
      showError(result.error || "Não foi possível enviar");
      setText((current) => current || value);
      return;
    }
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (coarse) return; // mobile keyboards: Enter = newline
    event.preventDefault();
    void submit();
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        {error && <div className="composer-error">{error}</div>}
        {busy && text.trim() && (
          <div className="composer-hint">steer — o pi recebe isso no próximo turno</div>
        )}
        <div className="composer-box">
          <textarea
            ref={textareaRef}
            className="composer-input"
            value={text}
            rows={1}
            placeholder={status === "running" ? "Mensagem (steer)…" : "Mensagem para o pi…"}
            aria-label="Mensagem"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <div className="composer-actions">
            {busy && (
              <button
                type="button"
                className="round-btn stop-btn"
                aria-label="Interromper"
                onClick={() => {
                  if (navigator.vibrate) navigator.vibrate(12);
                  void onAbort();
                }}
              >
                <Square size={13} fill="currentColor" />
              </button>
            )}
            <button
              type="button"
              className={`round-btn send-btn ${canSend ? "ready" : ""}`}
              aria-label={busy ? "Enviar como steer" : "Enviar"}
              disabled={!canSend}
              onClick={() => void submit()}
            >
              <ArrowUp size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
