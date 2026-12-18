import { useEffect } from "react";
import { Archive, X } from "lucide-react";
import type { SavedSession, SessionSummary } from "../types";
import { SessionList } from "./SessionList";
import { SavedSessionCard } from "./SavedSessions";

export function ArchivedSessionsSheet({
  open,
  onClose,
  live,
  saved,
  archivedIds,
  onRestore,
  onOpenLive,
  onOpenSaved,
  activeId,
  resumingPath,
}: {
  open: boolean;
  onClose: () => void;
  live: SessionSummary[];
  saved: SavedSession[];
  archivedIds: string[];
  onRestore: (key: string) => void;
  onOpenLive: (id: string) => void;
  onOpenSaved: (session: SavedSession) => void;
  activeId?: string | null;
  resumingPath?: string | null;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const empty = live.length === 0 && saved.length === 0;

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet archived-sheet" role="dialog" aria-modal="true" aria-label="Archived sessions">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Archived sessions</h2>
            <p>Hidden from your workspace. Restore a session to bring it back.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body archived-sheet-body">
          {empty ? (
            <div className="archived-empty">
              <span className="archived-empty-icon">
                <Archive size={20} />
              </span>
              <h3>No archived sessions</h3>
              <p>Archive a session to tuck it away without ending it or losing its transcript.</p>
            </div>
          ) : (
            <>
              {live.length > 0 && (
                <div className="archived-group">
                  <div className="archived-group-head">
                    <span>Live sessions</span>
                    <span className="count-chip">{live.length}</span>
                  </div>
                  <SessionList
                    sessions={live}
                    activeId={activeId}
                    onSelect={(id) => {
                      onClose();
                      onOpenLive(id);
                    }}
                    grouped
                    archivedIds={archivedIds}
                    archivedView
                    onToggleArchive={onRestore}
                  />
                </div>
              )}
              {saved.length > 0 && (
                <div className="archived-group">
                  <div className="archived-group-head">
                    <span>Saved sessions</span>
                    <span className="count-chip">{saved.length}</span>
                  </div>
                  <div className="saved-list archived-saved-list">
                    {saved.map((session) => {
                      const key = session.liveSessionId || session.id;
                      return (
                        <SavedSessionCard
                          key={session.path}
                          session={session}
                          busy={resumingPath === session.path}
                          disabled={Boolean(resumingPath) && resumingPath !== session.path}
                          archived
                          onToggleArchive={() => onRestore(key)}
                          onOpen={() => {
                            onClose();
                            onOpenSaved(session);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
