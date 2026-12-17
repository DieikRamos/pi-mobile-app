import { useEffect } from "react";
import { LayoutGrid, Plus, Power, X } from "lucide-react";
import type { Connection } from "../types";
import type { useBridge } from "../lib/useBridge";
import { HostCard } from "./HostCard";
import { LogoMark, Wordmark } from "./Logo";
import { SessionList } from "./SessionList";

export function Drawer({
  open,
  onClose,
  bridge,
  conn,
  onUnpair,
  onNewSession,
  onEndSession,
}: {
  open: boolean;
  onClose: () => void;
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onUnpair: () => void;
  onNewSession: () => void;
  onEndSession: () => void;
}) {
  const { state, sessions, detail, selectSession, closeSession } = bridge;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-root">
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Sessões">
        <div className="drawer-head">
          <div className="brand-row small">
            <LogoMark size={30} />
            <Wordmark />
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <HostCard
            conn={conn}
            hostname={sessions[0]?.hostname}
            online={state.phase === "online"}
            onUnpair={onUnpair}
            compact
          />
          <div className="section-head">
            <h2>Sessões ativas</h2>
            <span className="count-chip">{sessions.length}</span>
          </div>
          {sessions.length > 0 ? (
            <SessionList
              sessions={sessions}
              activeId={state.activeId}
              onSelect={(id) => {
                selectSession(id);
                onClose();
              }}
            />
          ) : (
            <div className="drawer-empty">
              Nenhuma sessão ativa. Rode <code>pi</code> e digite <code>/mobile</code> no computador.
            </div>
          )}
        </div>

        <div className="drawer-foot">
          <button
            type="button"
            className="ghost-btn accent"
            onClick={() => {
              onClose();
              onNewSession();
            }}
          >
            <Plus size={15} /> Nova sessão
          </button>
          {detail?.managed && (
            <button type="button" className="ghost-btn danger" onClick={onEndSession}>
              <Power size={14} /> Encerrar sessão
            </button>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              closeSession();
              onClose();
            }}
          >
            <LayoutGrid size={15} /> Todas as sessões
          </button>
        </div>
      </aside>
    </div>
  );
}
