import { useState } from "react";
import { Plus, Smartphone, Terminal, X, Zap } from "lucide-react";
import type { Connection } from "../types";
import { LogoMark, Wordmark } from "./Logo";
import { SessionList } from "./SessionList";
import { HostCard } from "./HostCard";
import { NewSessionSheet } from "./NewSessionSheet";
import type { useBridge } from "../lib/useBridge";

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
  const { state, sessions, selectSession, dismissNotice, createSession, listProjects } = bridge;
  const online = state.phase === "online";
  const hostname = sessions[0]?.hostname;
  const [newOpen, setNewOpen] = useState(false);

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
