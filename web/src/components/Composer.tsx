import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Brain,
  ChevronDown,
  Cpu,
  FileText,
  Loader2,
  Paperclip,
  Quote,
  Square,
  X,
} from "lucide-react";
import type { CommandInfo, FileSuggestion, PromptFile, PromptImage, SessionStatus } from "../types";
import {
  MAX_ATTACHMENTS,
  MAX_TOTAL_ATTACHMENT_BYTES,
  formatAttachmentBytes,
  prepareAttachmentFile,
  type PreparedAttachment,
} from "../lib/attachments";
import { formatQuotedPrompt } from "../lib/quote";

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
  model,
  thinkingLevel,
  onPickModel,
  onPickThinking,
  quote = null,
  onClearQuote,
  focusRequest = 0,
}: {
  status: SessionStatus;
  onSend: (text: string, images: PromptImage[], files: PromptFile[]) => Promise<SendResult>;
  onAbort: () => Promise<unknown> | void;
  commands?: CommandInfo[];
  onFiles?: (query: string) => Promise<FileSuggestion[]>;
  model?: string;
  thinkingLevel?: string;
  onPickModel?: () => void;
  onPickThinking?: () => void;
  quote?: { text: string; label: string } | null;
  onClearQuote?: () => void;
  focusRequest?: number;
}) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileSuggestion[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [attachments, setAttachments] = useState<PreparedAttachment[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [dropActive, setDropActive] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorTimer = useRef<number | undefined>(undefined);

  const busy = status === "running" || status === "waiting";
  const canSend = (text.trim().length > 0 || attachments.length > 0) && !sending && preparing === 0;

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

  const paletteOpen = slashOpen || atOpen;
  const paletteItems = slashOpen ? filteredCommands : files;
  const paletteCount = paletteItems.length;

  useEffect(() => {
    setActiveIndex(0);
  }, [slashOpen, atOpen, atQuery, slashQuery]);

  useEffect(() => {
    if (activeIndex >= paletteCount && paletteCount > 0) setActiveIndex(paletteCount - 1);
  }, [activeIndex, paletteCount]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  useEffect(() => {
    if (!focusRequest) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    window.requestAnimationFrame(() => {
      const end = el.value.length;
      el.setSelectionRange(end, end);
    });
  }, [focusRequest]);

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
    errorTimer.current = window.setTimeout(() => setError(null), 5000);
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
    setActiveIndex(0);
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

  const pickActivePaletteItem = () => {
    if (!paletteOpen || paletteCount === 0) return false;
    const item = paletteItems[Math.min(activeIndex, paletteCount - 1)];
    if (!item) return false;
    if (slashOpen) pickCommand(item as CommandInfo);
    else pickFile(item as FileSuggestion);
    return true;
  };

  const insertShortcut = (char: "/" | "@") => {
    const el = textareaRef.current;
    const currentCaret = el?.selectionStart ?? caret;
    const before = text.slice(0, currentCaret);
    const after = text.slice(currentCaret);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const inserted = `${needsSpace ? " " : ""}${char}`;
    const next = before + inserted + after;
    const nextCaret = before.length + inserted.length;
    setText(next);
    setCaret(nextCaret);
    setDismissed(false);
    setActiveIndex(0);
    if (el) {
      el.focus();
      window.requestAnimationFrame(() => {
        el.setSelectionRange(nextCaret, nextCaret);
      });
    }
  };

  const addAttachments = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    const room = Math.max(0, MAX_ATTACHMENTS - attachments.length);
    if (room === 0) {
      showError(`Maximum of ${MAX_ATTACHMENTS} attachments per message`);
      return;
    }
    const incoming = fileList.slice(0, room);
    if (fileList.length > incoming.length) {
      showError(`Maximum of ${MAX_ATTACHMENTS} attachments per message`);
    }
    setPreparing((count) => count + incoming.length);
    const results = await Promise.all(
      incoming.map(async (file) => {
        try {
          return await prepareAttachmentFile(file);
        } catch (err) {
          return { error: (err as Error)?.message || "Could not prepare the file" };
        }
      }),
    );
    setPreparing((count) => Math.max(0, count - incoming.length));
    const prepared = results.filter((result): result is PreparedAttachment => !("error" in result));
    const failure = results.find((result): result is { error: string } => "error" in result);
    const existingBytes = attachments.reduce((total, item) => total + item.bytes, 0);
    let totalBytes = existingBytes;
    const accepted: PreparedAttachment[] = [];
    let tooLarge = false;
    for (const item of prepared) {
      if (attachments.length + accepted.length >= MAX_ATTACHMENTS) break;
      if (totalBytes + item.bytes > MAX_TOTAL_ATTACHMENT_BYTES) {
        tooLarge = true;
        continue;
      }
      accepted.push(item);
      totalBytes += item.bytes;
    }
    if (failure) showError(failure.error);
    else if (tooLarge) showError("Attachments are too large (maximum 22 MB total)");
    if (accepted.length > 0) {
      setAttachments((current) => [...current, ...accepted].slice(0, MAX_ATTACHMENTS));
    }
  };

  const removeAttachment = (id: string) => {
    if (sending) return;
    setAttachments((current) => current.filter((item) => item.id !== id));
  };

  const submit = async () => {
    const rawValue = text.trim();
    if ((!rawValue && attachments.length === 0) || sending || preparing > 0) return;
    const value = quote ? formatQuotedPrompt(quote.text, rawValue) : rawValue;
    setSending(true);
    setError(null);
    setDismissed(true);
    const images: PromptImage[] = [];
    const files: PromptFile[] = [];
    for (const item of attachments) {
      if (item.kind === "image") {
        images.push({ type: "image", data: item.data, mimeType: item.mimeType });
      } else {
        files.push({ name: item.name, mimeType: item.mimeType, data: item.data });
      }
    }
    setText("");
    setCaret(0);
    let result: SendResult;
    try {
      result = await onSend(value, images, files);
    } catch (err) {
      result = { ok: false, error: (err as Error)?.message || "Could not send" };
    }
    setSending(false);
    if (!result.ok) {
      showError(result.error || "Could not send");
      setText((current) => current || rawValue);
      return;
    }
    onClearQuote?.();
    setAttachments([]);
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (paletteOpen && paletteCount > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % paletteCount);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + paletteCount) % paletteCount);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
        event.preventDefault();
        pickActivePaletteItem();
        return;
      }
      if (event.key === "Tab" && !event.shiftKey) {
        event.preventDefault();
        pickActivePaletteItem();
        return;
      }
      if (event.key === "Escape") {
        setDismissed(true);
        return;
      }
    }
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

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = Array.from(event.clipboardData?.files || []);
    if (pastedFiles.length > 0) {
      event.preventDefault();
      void addAttachments(pastedFiles);
    }
  };

  const dirOf = (filePath: string) => {
    const index = filePath.lastIndexOf("/");
    return index > 0 ? filePath.slice(0, index) : "";
  };

  const visibleCommands = slashOpen ? filteredCommands : [];

  return (
    <div className="composer-wrap">
      <div className="composer">
        {error && (
          <div className="composer-error" role="alert">
            {error}
          </div>
        )}

        {paletteOpen && (
          <div
            className={`composer-palette ${slashOpen ? "cmd-palette" : "file-palette"}`}
            role="listbox"
            aria-label={slashOpen ? "Commands" : "Files"}
          >
            <div className="palette-head">
              <span>{slashOpen ? "Commands" : "Project files"}</span>
              <span className="palette-head-hint">↑↓ navigate · Enter select · Esc close</span>
            </div>
            {slashOpen ? (
              <>
                {visibleCommands.map((command, index) => (
                  <button
                    key={command.name}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    className={`palette-item ${index === activeIndex ? "active" : ""}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => pickCommand(command)}
                  >
                    <span className="palette-cmd">/{command.name}</span>
                    {command.description && <span className="palette-desc">{command.description}</span>}
                    {command.source && SOURCE_LABEL[command.source] && (
                      <span className={`palette-src src-${command.source}`}>{SOURCE_LABEL[command.source]}</span>
                    )}
                  </button>
                ))}
                {visibleCommands.length === 0 && (
                  <div className="palette-empty">No command matching “{slashQuery}”</div>
                )}
              </>
            ) : (
              <>
                {filesLoading && files.length === 0 && (
                  <div className="palette-empty">
                    <Loader2 size={13} className="spin" /> searching files…
                  </div>
                )}
                {files.map((file, index) => (
                  <button
                    key={file.path}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    className={`palette-item file-item ${index === activeIndex ? "active" : ""}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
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
                    {atQuery ? `No file matching “${atQuery}”` : "No files in this folder"}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {(attachments.length > 0 || preparing > 0) && (
          <div className="composer-attachments" aria-label="Attached files">
            {attachments.map((item) =>
              item.kind === "image" ? (
                <div className="attachment-chip" key={item.id} title={item.name}>
                  <img src={item.preview} alt={item.name} />
                  <button
                    type="button"
                    className="attachment-remove"
                    onClick={() => removeAttachment(item.id)}
                    aria-label={`Remove ${item.name}`}
                    disabled={sending}
                  >
                    <X size={11} strokeWidth={2.6} />
                  </button>
                </div>
              ) : (
                <div
                  className="attachment-chip file-attachment"
                  key={item.id}
                  title={`${item.name} · ${formatAttachmentBytes(item.bytes)}`}
                >
                  <span className="file-attachment-icon" aria-hidden="true">
                    <FileText size={15} />
                  </span>
                  <span className="file-attachment-text">
                    <span className="file-attachment-name">{item.name}</span>
                    <span className="file-attachment-meta">{formatAttachmentBytes(item.bytes)}</span>
                  </span>
                  <button
                    type="button"
                    className="attachment-remove file-remove"
                    onClick={() => removeAttachment(item.id)}
                    aria-label={`Remove ${item.name}`}
                    disabled={sending}
                  >
                    <X size={11} strokeWidth={2.6} />
                  </button>
                </div>
              ),
            )}
            {preparing > 0 && (
              <div className="attachment-chip attachment-loading" aria-label="Preparing attachment">
                <Loader2 size={15} className="spin" />
              </div>
            )}
          </div>
        )}
        {preparing > 0 && (
          <div className="composer-preparing">
            <Loader2 size={11} className="spin" /> preparing attachments…
          </div>
        )}

        <div
          className={`composer-box ${dropActive ? "drop-active" : ""}`}
          onDragOver={(event) => {
            if (event.dataTransfer?.types?.includes("Files")) {
              event.preventDefault();
              setDropActive(true);
            }
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDropActive(false);
            const dropped = Array.from(event.dataTransfer?.files || []);
            if (dropped.length > 0) void addAttachments(dropped);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="composer-file-input"
            onChange={(event) => {
              const picked = Array.from(event.target.files || []);
              event.target.value = "";
              void addAttachments(picked);
            }}
          />
          {quote && (
            <div className="composer-quote" role="group" aria-label="Quoted selected text">
              <span className="composer-quote-icon" aria-hidden="true">
                <Quote size={13} />
              </span>
              <div className="composer-quote-body">
                <div className="composer-quote-head">
                  <span className="composer-quote-label">Quoted {quote.label}</span>
                  <button
                    type="button"
                    className="composer-quote-remove"
                    onClick={() => onClearQuote?.()}
                    aria-label="Remove quoted text"
                    title="Remove quote"
                    disabled={sending}
                  >
                    <X size={12} />
                  </button>
                </div>
                <p className="composer-quote-text">{quote.text}</p>
              </div>
            </div>
          )}
          <textarea
            ref={textareaRef}
            className="composer-input"
            value={text}
            rows={1}
            placeholder={
              quote
                ? "Write a reply to the quoted text…"
                : busy
                  ? "Steer the agent…"
                  : "Message or steer the agent..."
            }
            aria-label="Message"
            onChange={(event) => {
              setText(event.target.value);
              setCaret(event.target.selectionStart ?? event.target.value.length);
              setDismissed(false);
            }}
            onKeyDown={handleKeyDown}
            onKeyUp={syncCaret}
            onSelect={syncCaret}
            onClick={syncCaret}
            onPaste={handlePaste}
          />

          <div className="composer-toolbar">
            <div className="composer-tools">
              <button
                type="button"
                className="composer-tool-btn attach-btn"
                aria-label="Attach files"
                title="Attach files"
                disabled={sending || preparing > 0 || attachments.length >= MAX_ATTACHMENTS}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={15} strokeWidth={1.8} />
                <span>Attach</span>
              </button>
              <button
                type="button"
                className="composer-tool-btn composer-shortcut"
                aria-label="Mention a file"
                title="Mention a file (@)"
                onClick={() => insertShortcut("@")}
              >
                <span aria-hidden="true">@</span>
              </button>
              <button
                type="button"
                className="composer-tool-btn composer-shortcut"
                aria-label="Run a command"
                title="Commands (/)"
                onClick={() => insertShortcut("/")}
              >
                <span aria-hidden="true">/</span>
              </button>
            </div>

            <div className="composer-actions">
              {busy && (
                <button
                  type="button"
                  className="round-btn stop-btn"
                  aria-label="Abort"
                  title="Stop execution"
                  onClick={() => {
                    if (navigator.vibrate) navigator.vibrate(12);
                    void onAbort();
                  }}
                >
                  <Square size={11} fill="currentColor" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                className={`round-btn send-btn ${canSend ? "ready" : ""}`}
                aria-label={busy ? "Send as steer" : "Send"}
                title={busy ? "Send as steer" : "Send"}
                disabled={!canSend}
                onClick={() => void submit()}
              >
                <ArrowUp size={15} strokeWidth={2.2} />
                <span>{busy ? "Steer" : "Send"}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="composer-meta">
          {(onPickModel || model) && (
            <button
              type="button"
              className="composer-meta-btn"
              onClick={onPickModel}
              disabled={!onPickModel}
              title="Change model"
            >
              <Cpu size={13} strokeWidth={1.8} />
              <span>{model || "Model"}</span>
              <ChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          {(onPickThinking || thinkingLevel) && (
            <button
              type="button"
              className="composer-meta-btn"
              onClick={onPickThinking}
              disabled={!onPickThinking}
              title="Change reasoning level"
            >
              <Brain size={13} strokeWidth={1.8} />
              <span>
                {thinkingLevel
                  ? thinkingLevel.charAt(0).toUpperCase() + thinkingLevel.slice(1)
                  : "Thinking"}
              </span>
              <ChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          {busy && (text.trim() || attachments.length > 0) && !paletteOpen && (
            <span className="composer-hint">Steer — pi gets this on the next turn</span>
          )}
        </div>
      </div>
    </div>
  );
}
