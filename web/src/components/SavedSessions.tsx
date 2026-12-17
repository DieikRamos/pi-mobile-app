import { useEffect, useState } from "react";
import { AlertCircle, FolderOpen, History, Loader2, Radio, X } from "lucide-react";
import type { SavedSession } from "../types";
import { baseName, homeShorten, relativeTime } from "../lib/format";

export function savedSessionTitle(session: SavedSession): string {
  return session.name?.trim() || baseName(session.cwd) || "Sessão";
}

export function SavedSessionCard({
  session,
  active,
  busy,
  disabled,
  onOpen,
}: {
  session: SavedSession;
  active?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={`session-card saved-card ${active ? "active" : ""} ${busy ? "busy" : ""}`}
      disabled={disabled}
      onClick={onOpen}
    >
      <div className="session-top">
        <span className={`saved-icon ${session.live ? "live" : ""}`}>
          {busy ? <Loader2 size={13} className="spin" /> : session.live ? <Radio size={13} /> : <History size={13} />}
        </span>
        <span className="session-title">{savedSessionTitle(session)}</span>
        <span className="session-time">{relativeTime(session.updatedAt)}</span>
      </div>
      {session.preview && <div className="session-preview">{session.preview}</div>}
      <div className="session-meta">
        <span className="meta-item">
          <FolderOpen size={11} />
          {baseName(session.cwd) || "—"}
        </span>
        {session.model?.id && <span className="meta-item">{session.model.name || session.model.id}</span>}
        <span className="meta-item">
          {session.messageCount} {session.messageCount === 1 ? "mensagem" : "mensagens"}
        </span>
        {session.live && <span className="meta-badge live">ao vivo</span>}
      </div>
    </button>
  );
}

export function SavedSessionsSheet({
  open,
  onClose,
  cwd,
  listSavedSessions,
  resumeSession,
  selectSession,
}: {
  open: boolean;
  onClose: () => void;
  cwd?: string;
  listSavedSessions: (cwd?: string) => Promise<{ ok: boolean; sessions: SavedSession[]; error?: string }>;
  resumeSession: (sessionPath: string) => Promise<{ ok: boolean; sessionId?: string; error?: string }>;
  selectSession: (id: string) => void;
}) {
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyPath, setBusyPath] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBusyPath(null);
    void listSavedSessions(cwd || undefined).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) setSessions(result.sessions);
      else setError(result.error || "Não foi possível listar as sessões salvas.");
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
      setError(result.error || "Não foi possível abrir a sessão.");
    }
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={() => !busyPath && onClose()} />
      <section className="sheet saved-sheet" role="dialog" aria-modal="true" aria-label="Sessões salvas">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Sessões salvas</h2>
            <p>{cwd ? homeShorten(cwd) : "Todas as pastas"}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={Boolean(busyPath)} aria-label="Fechar">
            <X size={18} />
          </button>
        </header>

        <div className="sheet-body">
          {error && (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}
          {loading ? (
            <div className="picker-state">
              <Loader2 size={16} className="spin" /> Carregando sessões…
            </div>
          ) : sessions.length === 0 ? (
            <div className="picker-state">Nenhuma sessão salva nesta pasta ainda.</div>
          ) : (
            <div className="saved-list">
              {sessions.map((session) => (
                <SavedSessionCard
                  key={session.path}
                  session={session}
                  busy={busyPath === session.path}
                  disabled={Boolean(busyPath) && busyPath !== session.path}
                  onOpen={() => void openSession(session)}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
