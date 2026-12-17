import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileText, Loader2, Square } from "lucide-react";
import type { CommandInfo, FileSuggestion, SessionStatus } from "../types";

type SendResult = { ok: boolean; error?: string };

const SOURCE_LABEL: Record<string, string> = {
  builtin: "app",
  extension: "ext",
  prompt: "prompt",
  skill: "skill",
};

export function Composer({
  status,
  onSend,
  onAbort,
  commands = [],
  onFiles,
}: {
  status: SessionStatus;
  onSend: (text: string) => Promise<SendResult>;
  onAbort: () => Promise<unknown> | void;
  commands?: CommandInfo[];
  onFiles?: (query: string) => Promise<FileSuggestion[]>;
}) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileSuggestion[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const errorTimer = useRef<number | undefined>(undefined);

  const busy = status === "running" || status === "waiting";
  const canSend = text.trim().length > 0 && !sending;

  // `/command` palette: only while the whole text is the command token.
  const slashMatch = /^\/([^\s]*)$/.exec(text);
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null;
  const slashOpen = !dismissed && slashQuery !== null && commands.length > 0;
  const filteredCommands = slashOpen
    ? commands
        .filter((command) => {
          const name = command.name.toLowerCase();
          return name.startsWith(slashQuery || "") || name.includes(slashQuery || "");
        })
        .slice(0, 12)
    : [];

  // `@file` palette: token ending at the caret.
  const beforeCaret = text.slice(0, caret);
  const atMatch = /(^|\s)@([^\s@]*)$/.exec(beforeCaret);
  const atQuery = atMatch ? atMatch[2] : null;
  const atStart = atMatch ? caret - atMatch[2].length - 1 : -1;
  const atOpen = !dismissed && atMatch !== null && Boolean(onFiles);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  useEffect(() => {
    if (!atOpen || !onFiles) {
      setFiles([]);
      return;
    }
    let cancelled = false;
    setFilesLoading(true);
    const timer = window.setTimeout(() => {
      onFiles(atQuery || "")
        .then((result) => {
          if (cancelled) return;
          setFiles(result);
          setFilesLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setFiles([]);
          setFilesLoading(false);
        });
    }, 110);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [atOpen, atQuery, onFiles]);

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

  const syncCaret = () => {
    const el = textareaRef.current;
    if (el) setCaret(el.selectionStart ?? el.value.length);
  };

  const pickCommand = (command: CommandInfo) => {
    const next = `/${command.name} `;
    setText(next);
    setCaret(next.length);
    setDismissed(false);
    const el = textareaRef.current;
    if (el) {
      el.focus();
      window.requestAnimationFrame(() => {
        el.setSelectionRange(next.length, next.length);
      });
    }
  };

  const pickFile = (file: FileSuggestion) => {
    const el = textareaRef.current;
    const currentCaret = el?.selectionStart ?? caret;
    const before = text.slice(0, atStart);
    const after = text.slice(currentCaret);
    const inserted = `@${file.path} `;
    const next = before + inserted + after;
    const nextCaret = before.length + inserted.length;
    setText(next);
    setCaret(nextCaret);
    setDismissed(true);
    setFiles([]);
    if (el) {
      el.focus();
      window.requestAnimationFrame(() => {
        el.setSelectionRange(nextCaret, nextCaret);
      });
    }
  };

  const submit = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setError(null);
    setDismissed(true);
    setText("");
    setCaret(0);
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
    if (event.key === "Escape") {
      setDismissed(true);
      return;
    }
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (coarse) return; // mobile keyboards: Enter = newline
    event.preventDefault();
    void submit();
  };

  const paletteOpen = slashOpen || atOpen;
  const dirOf = (filePath: string) => {
    const index = filePath.lastIndexOf("/");
    return index > 0 ? filePath.slice(0, index) : "";
  };

  return (
    <div className="composer-wrap">
      <div className="composer">
        {error && <div className="composer-error">{error}</div>}
        {busy && text.trim() && !paletteOpen && (
          <div className="composer-hint">steer — o pi recebe isso no próximo turno</div>
        )}

        {paletteOpen && (
          <div className={`composer-palette ${slashOpen ? "cmd-palette" : "file-palette"}`} role="listbox">
            {slashOpen ? (
              <>
                {filteredCommands.map((command) => (
                  <button
                    key={command.name}
                    type="button"
                    className="palette-item"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickCommand(command)}
                  >
                    <span className="palette-cmd">/{command.name}</span>
                    {command.description && <span className="palette-desc">{command.description}</span>}
                    {command.source && SOURCE_LABEL[command.source] && (
                      <span className={`palette-src src-${command.source}`}>{SOURCE_LABEL[command.source]}</span>
                    )}
                  </button>
                ))}
                {filteredCommands.length === 0 && <div className="palette-empty">Nenhum comando com “{slashQuery}”</div>}
              </>
            ) : (
              <>
                {filesLoading && files.length === 0 && (
                  <div className="palette-empty">
                    <Loader2 size={13} className="spin" /> procurando arquivos…
                  </div>
                )}
                {files.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    className="palette-item file-item"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickFile(file)}
                  >
                    <FileText size={14} className="palette-file-icon" />
                    <span className="palette-file">
                      <span className="palette-file-name">{file.name}</span>
                      {dirOf(file.path) && <span className="palette-file-dir">{dirOf(file.path)}</span>}
                    </span>
                  </button>
                ))}
                {!filesLoading && files.length === 0 && (
                  <div className="palette-empty">
                    {atQuery ? `Nenhum arquivo com “${atQuery}”` : "Nenhum arquivo na pasta"}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="composer-box">
          <textarea
            ref={textareaRef}
            className="composer-input"
            value={text}
            rows={1}
            placeholder={status === "running" ? "Mensagem (steer)… / @ arquivos" : "Mensagem para o pi… / @ arquivos"}
            aria-label="Mensagem"
            onChange={(event) => {
              setText(event.target.value);
              setCaret(event.target.selectionStart ?? event.target.value.length);
              setDismissed(false);
            }}
            onKeyDown={handleKeyDown}
            onKeyUp={syncCaret}
            onSelect={syncCaret}
            onClick={syncCaret}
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
