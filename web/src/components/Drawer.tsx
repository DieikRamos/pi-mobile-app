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
  variant = "overlay",
}: {
  open: boolean;
  onClose: () => void;
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onUnpair: () => void;
  onNewSession: () => void;
  onEndSession: () => void;
  variant?: "overlay" | "sidebar";
}) {
  const { state, sessions, detail, selectSession, closeSession } = bridge;
  const sidebar = variant === "sidebar";

  useEffect(() => {
    if (!open || sidebar) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, sidebar]);

  if (!open && !sidebar) return null;

  const waiting = sessions.filter((session) => session.status === "waiting" && !session.offline).length;
  const running = sessions.filter((session) => session.status === "running" && !session.offline).length;

  const panel = (
    <aside
      className={`drawer ${sidebar ? "desktop-sidebar" : ""}`.trim()}
      role={sidebar ? undefined : "dialog"}
      aria-modal={sidebar ? undefined : true}
      aria-label="Sessions"
    >
      <div className="drawer-head">
        <div className="brand-row small">
          <LogoMark size={26} />
          <Wordmark />
        </div>
        <button type="button" className="icon-btn drawer-close-btn" onClick={onClose} aria-label="Close">
          <X size={17} />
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

        <div className="drawer-section-head">
          <span className="drawer-section-title">Sessions</span>
          <span className="count-chip">{sessions.length}</span>
        </div>
        {(waiting > 0 || running > 0) && (
          <div className="drawer-summary">
            {waiting > 0 && (
              <span className="summary-pill attention">
                <span className="status-dot status-waiting" aria-hidden="true" /> {waiting} waiting
              </span>
            )}
            {running > 0 && (
              <span className="summary-pill running">
                <span className="status-dot status-running" aria-hidden="true" /> {running} running
              </span>
            )}
          </div>
        )}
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
            No active sessions. Run <code>pi</code> and type <code>/mobile</code> on the computer.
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
          <Plus size={15} /> New session
        </button>
        {detail?.managed && (
          <button type="button" className="ghost-btn danger" onClick={onEndSession}>
            <Power size={14} /> End session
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
          <LayoutGrid size={15} /> All sessions
        </button>
      </div>
    </aside>
  );

  if (sidebar) return panel;

  return (
    <div className="drawer-root">
      <div className="scrim" onClick={onClose} />
      {panel}
    </div>
  );
}
