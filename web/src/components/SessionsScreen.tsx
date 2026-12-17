import { useEffect, useMemo, useState } from "react";
import { FolderOpen, Loader2, Plus, Smartphone, Terminal, X, Zap } from "lucide-react";
import type { Connection, SavedSession } from "../types";
import { LogoMark, Wordmark } from "./Logo";
import { SessionList } from "./SessionList";
import { HostCard } from "./HostCard";
import { NewSessionSheet } from "./NewSessionSheet";
import { SavedSessionCard } from "./SavedSessions";
import type { useBridge } from "../lib/useBridge";
import { baseName, homeShorten } from "../lib/format";

function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as any).Capacitor?.isNativePlatform?.());
}

export function EmptySessions() {
  return (
    <div className="empty-state">
      <div className="empty-orbit">
        <span className="orbit-ring ring-1" />
        <span className="orbit-ring ring-2" />
        <LogoMark size={64} />
      </div>
      <h2>Nenhuma sessão ativa</h2>
      <p>Abra o pi no computador e esta sessão aparece aqui na hora.</p>
      <div className="steps">
        <div className="step">
          <span className="step-num">1</span>
          <div className="step-body">
            <div className="step-title">No computador, rode o pi</div>
            <code className="step-code">
              <Terminal size={12} /> pi
            </code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">2</span>
          <div className="step-body">
            <div className="step-title">Dentro do pi, digite</div>
            <code className="step-code">
              <Smartphone size={12} /> /mobile
            </code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">3</span>
          <div className="step-body">
            <div className="step-title">O link e o código aparecem no terminal</div>
            <div className="step-sub">
              Ou toque em <strong>Nova sessão</strong> e inicie um pi daqui mesmo, com aprovações no celular.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SessionsScreen({
  bridge,
  conn,
  onUnpair,
}: {
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onUnpair: () => void;
}) {
  const {
    state,
    sessions,
    selectSession,
    dismissNotice,
    createSession,
    listProjects,
    listSavedSessions,
    resumeSession,
  } = bridge;
  const online = state.phase === "online";
  const hostname = sessions[0]?.hostname;
  const [newOpen, setNewOpen] = useState(false);
  const [saved, setSaved] = useState<SavedSession[]>([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [resumingPath, setResumingPath] = useState<string | null>(null);

  const liveKey = sessions
    .map((session) => session.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (state.phase !== "online") return;
    let cancelled = false;
    void listSavedSessions().then((result) => {
      if (cancelled) return;
      setSavedLoading(false);
      if (result.ok) {
        setSaved(result.sessions);
        setSavedError(null);
      } else {
        setSavedError(result.error || "Não foi possível listar as sessões salvas.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [listSavedSessions, liveKey, state.phase]);

  const groups = useMemo(() => {
    const map = new Map<string, SavedSession[]>();
    for (const session of saved) {
      const key = session.cwd || "";
      const list = map.get(key) || [];
      list.push(session);
      map.set(key, list);
    }
    return [...map.entries()]
      .map(([cwd, items]) => ({
        cwd,
        items: items.slice().sort((a, b) => b.updatedAt - a.updatedAt),
        latest: Math.max(...items.map((item) => item.updatedAt)),
      }))
      .sort((a, b) => b.latest - a.latest);
  }, [saved]);

  const openSaved = async (session: SavedSession) => {
    if (resumingPath) return;
    if (session.liveSessionId) {
      selectSession(session.liveSessionId);
      return;
    }
    setResumingPath(session.path);
    setSavedError(null);
    const result = await resumeSession(session.path);
    setResumingPath(null);
    if (result.ok && result.sessionId) {
      selectSession(result.sessionId);
    } else {
      setSavedError(result.error || "Não foi possível abrir a sessão.");
    }
  };

  return (
    <div className="sessions-page">
      <header className="brand-head">
        <div className="brand-row">
          <LogoMark size={42} />
          <Wordmark />
        </div>
        <h1 className="tagline">Seu pi, no seu bolso.</h1>
      </header>

      <HostCard conn={conn} hostname={hostname} online={online} onUnpair={onUnpair} />

      <button
        type="button"
        className="new-session-btn"
        onClick={() => setNewOpen(true)}
        disabled={!online}
      >
        <span className="new-session-icon">
          <Plus size={17} />
        </span>
        <span className="new-session-text">
          <span className="new-session-title">Nova sessão</span>
          <span className="new-session-sub">Escolha um projeto e rode o pi pelo celular</span>
        </span>
      </button>

      {state.endedNotice && (
        <div className="notice notice-neutral" role="status">
          <Zap size={15} />
          <span>{state.endedNotice}</span>
          <button type="button" className="notice-close" aria-label="Fechar aviso" onClick={dismissNotice}>
            <X size={14} />
          </button>
        </div>
      )}

      <section className="sessions-section">
        <div className="section-head">
          <h2>Sessões ativas</h2>
          <span className="count-chip">{sessions.length}</span>
        </div>
        {sessions.length > 0 ? (
          <SessionList sessions={sessions} activeId={state.activeId} onSelect={selectSession} />
        ) : (
          <EmptySessions />
        )}
      </section>

      <section className="sessions-section saved-section">
        <div className="section-head">
          <h2>Sessões salvas</h2>
          <span className="count-chip">{saved.length}</span>
        </div>

        {savedError && (
          <div className="pairing-error" role="alert">
            <span>{savedError}</span>
          </div>
        )}

        {savedLoading ? (
          <div className="saved-state">
            <Loader2 size={15} className="spin" /> Carregando sessões salvas…
          </div>
        ) : groups.length === 0 ? (
          <div className="saved-state">
            Nenhuma sessão salva ainda. As conversas do pi aparecem aqui, agrupadas por pasta.
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.cwd || "sem-pasta"} className="folder-group">
              <div className="folder-head">
                <span className="folder-icon">
                  <FolderOpen size={14} />
                </span>
                <span className="folder-info">
                  <span className="folder-name">{baseName(group.cwd) || "Sem pasta"}</span>
                  <span className="folder-path">{homeShorten(group.cwd) || "—"}</span>
                </span>
                <span className="folder-count">{group.items.length}</span>
              </div>
              <div className="saved-list">
                {group.items.map((session) => (
                  <SavedSessionCard
                    key={session.path}
                    session={session}
                    active={state.activeId === session.liveSessionId || state.activeId === session.id}
                    busy={resumingPath === session.path}
                    disabled={Boolean(resumingPath) && resumingPath !== session.path}
                    onOpen={() => void openSaved(session)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      <footer className="sessions-foot">
        <span className="foot-dot" /> pi mobile · na mesma rede local, sem nuvem
        {!isNativeShell() && (
          <a className="apk-link small" href="/pi-mobile.apk" download>
            Baixar APK Android
          </a>
        )}
      </footer>

      <NewSessionSheet
        open={newOpen}
        onClose={() => setNewOpen(false)}
        listProjects={listProjects}
        createSession={createSession}
        onCreated={(sessionId) => {
          setNewOpen(false);
          selectSession(sessionId);
        }}
      />
    </div>
  );
}
