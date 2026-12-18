import { useEffect, useMemo, useRef, useState } from "react";
import { CheckSquare, Loader2, Search, Square, X } from "lucide-react";
import type { SessionDetail, SessionSummary } from "../types";
import { baseName, modelLabel } from "../lib/format";
import { sessionTitle } from "./SessionList";
import { MessageList } from "./MessageList";

function sessionStatus(session: SessionSummary): { label: string; className: string } {
  if (session.offline) return { label: "offline", className: "offline" };
  if (session.sleeping) return { label: "sleeping", className: "sleeping" };
  if (session.status === "waiting") return { label: "waiting", className: "waiting" };
  if (session.status === "running") return { label: "running", className: "running" };
  return { label: "ready", className: "ready" };
}

export function SplitViewSheet({
  open,
  sessions,
  activeId,
  selectedIds,
  onApply,
  onClose,
}: {
  open: boolean;
  sessions: SessionSummary[];
  activeId: string | null;
  selectedIds: string[];
  onApply: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const selectedKey = selectedIds.join("|");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const valid = selectedIds.filter((id) => sessions.some((session) => session.id === id));
    const initial = [...new Set([activeId, ...valid].filter(Boolean) as string[])].slice(0, 3);
    setPicked(initial);
  }, [open, activeId, selectedKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = sessions.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return list;
    return list.filter((session) =>
      [sessionTitle(session), session.cwd, baseName(session.cwd), modelLabel(session.model), session.preview]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [sessions, query]);

  if (!open) return null;

  const toggle = (id: string) => {
    if (id === activeId) return;
    setPicked((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= 3) return current;
      return [...current, id];
    });
  };

  const canApply = picked.length >= 2 && picked.length <= 3;

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet split-sheet" role="dialog" aria-modal="true" aria-label="Multi-session view">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Multi-session view</h2>
            <p>Choose up to 3 sessions to watch live together. The composer replies to the focused session.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body">
          <div className="picker-search">
            <Search size={15} />
            <input
              className="picker-search-input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search sessions…"
              aria-label="Search sessions"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="picker-state">No sessions match “{query.trim()}”.</div>
          ) : (
            <div className="split-pick-list">
              {filtered.map((session) => {
                const isActive = session.id === activeId;
                const isPicked = picked.includes(session.id);
                const atLimit = picked.length >= 3 && !isPicked;
                const status = sessionStatus(session);
                return (
                  <button
                    key={session.id}
                    type="button"
                    className={`split-pick-item ${isActive ? "active" : ""} ${isPicked ? "picked" : ""}`}
                    disabled={atLimit}
                    onClick={() => toggle(session.id)}
                    aria-pressed={isPicked}
                  >
                    <span className="split-pick-check" aria-hidden="true">
                      {isPicked ? <CheckSquare size={16} /> : <Square size={16} />}
                    </span>
                    <span className="split-pick-body">
                      <span className="split-pick-title-row">
                        <span className="split-pick-title">{sessionTitle(session)}</span>
                        {isActive && <span className="split-pick-tag">Current</span>}
                      </span>
                      <span className="split-pick-meta">
                        {baseName(session.cwd) || "Pi"} · {modelLabel(session.model) || "Model"} ·{" "}
                        <span className={`split-pick-status status-${status.className}`}>{status.label}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="split-sheet-foot">
            <span className="split-picked-count">{picked.length}/3 selected</span>
            <button
              type="button"
              className="primary-btn"
              disabled={!canApply}
              onClick={() => onApply(picked)}
            >
              View {picked.length} sessions
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function SessionPane({
  summary,
  detail,
  focused,
  canClose,
  onFocus,
  onClose,
}: {
  summary: SessionSummary;
  detail: SessionDetail | null;
  focused: boolean;
  canClose: boolean;
  onFocus: () => void;
  onClose: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const title = sessionTitle(summary);
  const status = sessionStatus(summary);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [detail?.messages, detail?.status]);

  return (
    <section className={`split-pane ${focused ? "focused" : ""}`} aria-label={`${title} split pane`}>
      <header className="pane-head">
        <button
          type="button"
          className="pane-focus-btn"
          onClick={onFocus}
          aria-label={`Focus ${title}`}
          aria-pressed={focused}
        >
          <span className={`status-dot status-${status.className}`} aria-hidden="true" />
          <span className="pane-title">{title}</span>
          <span className="pane-meta">
            {baseName(summary.cwd) || "Pi"} · {status.label}
          </span>
          {focused && <span className="pane-focused-tag">Focused</span>}
        </button>
        {canClose && (
          <button
            type="button"
            className="icon-btn pane-close"
            onClick={onClose}
            aria-label={`Remove ${title} from split view`}
          >
            <X size={15} />
          </button>
        )}
      </header>
      <div className="pane-messages" ref={scrollRef}>
        <div className="pane-messages-inner">
          {detail ? (
            <MessageList detail={detail} />
          ) : (
            <div className="session-loading">
              <span>
                <Loader2 size={13} className="spin" /> Loading {title}…
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
