import { useEffect, useState } from "react";
import { AlertCircle, Hand } from "lucide-react";
import type { DialogResponse, UiPrompt } from "../types";

type ActivePrompt = NonNullable<UiPrompt> & { requestId: string };

export function DialogPrompt({
  prompt,
  onRespond,
}: {
  prompt: ActivePrompt;
  onRespond: (response: DialogResponse) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [value, setValue] = useState(prompt.prefill || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    setValue(prompt.prefill || "");
    setBusy(false);
    setError(null);
  }, [prompt.requestId, prompt.prefill]);

  useEffect(() => {
    if (!prompt.timeout) {
      setRemaining(null);
      return;
    }
    const end = Date.now() + prompt.timeout;
    setRemaining(Math.ceil(prompt.timeout / 1000));
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    }, 500);
    return () => window.clearInterval(timer);
  }, [prompt.requestId, prompt.timeout]);

  const respond = async (response: DialogResponse) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await onRespond(response);
    if (!result.ok) {
      setBusy(false);
      setError(result.error || "Could not respond.");
    }
  };

  const kind = prompt.kind;
  const canSubmitText = !busy && value.trim().length > 0;

  return (
    <div className="dialog-root">
      <div className="dialog-scrim" />
      <section className="dialog-sheet" role="alertdialog" aria-modal="true" aria-label={prompt.title || "Pi needs a decision"}>
        <div className="sheet-handle" />
        <div className="dialog-badge">
          <span className="dialog-badge-label">
            <Hand size={12} /> pi needs you
          </span>
          {remaining !== null && <span className="dialog-timer">{remaining}s</span>}
        </div>
        <h2 className="dialog-title">{prompt.title || "Pi needs a decision"}</h2>
        {prompt.message && <p className="dialog-message">{prompt.message}</p>}

        {kind === "select" && (
          <div className="dialog-options">
            {(prompt.options || []).map((option, index) => (
              <button
                key={`${option}-${index}`}
                type="button"
                className="dialog-option"
                disabled={busy}
                onClick={() => void respond({ value: option })}
              >
                {option}
              </button>
            ))}
          </div>
        )}

        {kind === "input" && (
          <input
            className="field-input dialog-input"
            value={value}
            placeholder={prompt.placeholder || ""}
            disabled={busy}
            autoFocus
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (canSubmitText) void respond({ value });
              }
            }}
          />
        )}

        {kind === "editor" && (
          <textarea
            className="field-input dialog-textarea"
            value={value}
            rows={6}
            disabled={busy}
            onChange={(event) => setValue(event.target.value)}
          />
        )}

        {error && (
          <div className="pairing-error" role="alert">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {kind === "confirm" ? (
          <div className="dialog-buttons">
            <button type="button" className="ghost-btn" disabled={busy} onClick={() => void respond({ confirmed: false })}>
              Cancel
            </button>
            <button type="button" className="primary-btn" disabled={busy} onClick={() => void respond({ confirmed: true })}>
              Confirm
            </button>
          </div>
        ) : kind === "select" ? (
          <button
            type="button"
            className="ghost-btn dialog-cancel"
            disabled={busy}
            onClick={() => void respond({ cancelled: true })}
          >
            Cancel
          </button>
        ) : (
          <div className="dialog-buttons">
            <button type="button" className="ghost-btn" disabled={busy} onClick={() => void respond({ cancelled: true })}>
              Cancel
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!canSubmitText}
              onClick={() => void respond({ value })}
            >
              {kind === "editor" ? "Save" : "Send"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
