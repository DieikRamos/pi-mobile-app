import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronRight, History, Loader2, Radio, Search, Star, X } from "lucide-react";
import type { SavedSession } from "../types";
import { baseName, homeShorten, relativeTime } from "../lib/format";

export function savedSessionTitle(session: SavedSession): string {
  return session.name?.trim() || baseName(session.cwd) || "Session";
}

export function SavedSessionCard({
  session,
  active,
  busy,
  disabled,
  pinned = false,
  onTogglePin,
  onOpen,
}: {
  session: SavedSession;
  active?: boolean;
  busy?: boolean;
  disabled?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
  onOpen: () => void;
}) {
  return (
    <div className={`session-card saved-card ${active ? "active" : ""} ${busy ? "busy" : ""} ${pinned ? "pinned" : ""}`.trim()}>
      <button
        type="button"
        className="session-open"
        disabled={disabled}
        onClick={onOpen}
        aria-current={active ? "true" : undefined}
      >
        <span className={`saved-icon ${session.live ? "live" : ""}`}>
          {busy ? <Loader2 size={13} className="spin" /> : session.live ? <Radio size={13} /> : <History size={13} />}
        </span>
        <span className="session-main">
          <span className="session-top">
            <span className="session-title">{savedSessionTitle(session)}</span>
            <span className="session-time">{relativeTime(session.updatedAt)}</span>
          </span>
          {session.preview && <span className="session-preview">{session.preview}</span>}
          <span className="session-meta">
            {session.model?.id && <span className="meta-item">{session.model.name || session.model.id}</span>}
            <span className="meta-item">
              {session.messageCount} {session.messageCount === 1 ? "message" : "messages"}
            </span>
            {session.live && <span className="meta-badge live">live</span>}
          </span>
        </span>
      </button>
      <span className="session-actions">
        {onTogglePin && (
          <button
            type="button"
            className={`session-pin-btn ${pinned ? "active" : ""}`.trim()}
            onClick={onTogglePin}
            aria-label={pinned ? "Unpin session" : "Pin session"}
            aria-pressed={pinned}
            title={pinned ? "Unpin session" : "Pin session"}
          >
            <Star size={14} fill={pinned ? "currentColor" : "none"} />
          </button>
        )}
        <ChevronRight size={15} className="session-chev" aria-hidden="true" />
      </span>
    </div>
  );
}

export function SavedSessionsSheet({
  open,
  onClose,
  cwd,
  listSavedSessions,
  resumeSession,
  selectSession,
  pinnedIds = [],
  onTogglePin,
}: {
  open: boolean;
  onClose: () => void;
  cwd?: string;
  listSavedSessions: (cwd?: string) => Promise<{ ok: boolean; sessions: SavedSession[]; error?: string }>;
  resumeSession: (sessionPath: string) => Promise<{ ok: boolean; sessionId?: string; error?: string }>;
  selectSession: (id: string) => void;
  pinnedIds?: string[];
  onTogglePin?: (key: string) => void;
}) {
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBusyPath(null);
    setQuery("");
    void listSavedSessions(cwd || undefined).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) setSessions(result.sessions);
      else setError(result.error || "Could not list saved sessions.");
    });
    return () => {
      cancelled = true;
    };
  }, [open, cwd, listSavedSessions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyPath) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busyPath, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((session) =>
      [savedSessionTitle(session), session.cwd, session.preview, session.model?.name, session.model?.id]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [sessions, query]);

  if (!open) return null;

  const openSession = async (session: SavedSession) => {
    if (busyPath) return;
    if (session.liveSessionId) {
      selectSession(session.liveSessionId);
      onClose();
      return;
    }
    setBusyPath(session.path);
    setError(null);
    const result = await resumeSession(session.path);
    setBusyPath(null);
    if (result.ok && result.sessionId) {
      selectSession(result.sessionId);
      onClose();
    } else {
      setError(result.error || "Could not open the session.");
    }
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={() => !busyPath && onClose()} />
      <section className="sheet saved-sheet" role="dialog" aria-modal="true" aria-label="Saved sessions">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Resume a session</h2>
            <p>{cwd ? homeShorten(cwd) : "All folders"}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={Boolean(busyPath)} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body">
          {sessions.length > 0 && (
            <div className="picker-search">
              <Search size={15} />
              <input
                className="picker-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search saved sessions…"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          )}
          {error && (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}
          {loading ? (
            <div className="picker-state">
              <Loader2 size={16} className="spin" /> Loading sessions…
            </div>
          ) : sessions.length === 0 ? (
            <div className="picker-state">No saved sessions in this folder yet.</div>
          ) : filtered.length === 0 ? (
            <div className="picker-state">No saved sessions match “{query.trim()}”.</div>
          ) : (
            <div className="saved-list">
              {filtered.map((session) => {
                const pinKey = session.liveSessionId || session.id;
                return (
                  <SavedSessionCard
                    key={session.path}
                    session={session}
                    busy={busyPath === session.path}
                    disabled={Boolean(busyPath) && busyPath !== session.path}
                    pinned={pinnedIds.includes(pinKey)}
                    onTogglePin={onTogglePin ? () => onTogglePin(pinKey) : undefined}
                    onOpen={() => void openSession(session)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
