import { useEffect } from "react";
import { ChevronRight, Columns2, GitBranch, Inbox, X } from "lucide-react";

export function SessionToolsSheet({
  open,
  onClose,
  onInbox,
  onGit,
  onSplit,
  inboxCount,
  splitOpen,
}: {
  open: boolean;
  onClose: () => void;
  onInbox: () => void;
  onGit: () => void;
  onSplit: () => void;
  inboxCount: number;
  splitOpen: boolean;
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

  const run = (callback: () => void) => {
    onClose();
    callback();
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet tools-sheet" role="dialog" aria-modal="true" aria-label="Session tools">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Session tools</h2>
            <p>Approvals, working tree changes and multi-session views.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>
        <div className="sheet-body">
          <div className="tool-action-list">
            <button type="button" className="tool-action" onClick={() => run(onInbox)}>
              <span className={`tool-action-icon ${inboxCount > 0 ? "attention" : ""}`}>
                <Inbox size={16} />
              </span>
              <span className="tool-action-body">
                <span className="tool-action-title">Approval inbox</span>
                <span className="tool-action-sub">
                  {inboxCount > 0
                    ? `${inboxCount} pending request${inboxCount === 1 ? "" : "s"} across sessions`
                    : "No pending approvals"}
                </span>
              </span>
              {inboxCount > 0 && <span className="tool-action-count">{inboxCount}</span>}
              <ChevronRight size={15} className="tool-action-chev" aria-hidden="true" />
            </button>
            <button type="button" className="tool-action" onClick={() => run(onGit)}>
              <span className="tool-action-icon">
                <GitBranch size={16} />
              </span>
              <span className="tool-action-body">
                <span className="tool-action-title">Git changes</span>
                <span className="tool-action-sub">Review working tree branch, files and diff</span>
              </span>
              <ChevronRight size={15} className="tool-action-chev" aria-hidden="true" />
            </button>
            <button type="button" className="tool-action" onClick={() => run(onSplit)}>
              <span className="tool-action-icon">
                <Columns2 size={16} />
              </span>
              <span className="tool-action-body">
                <span className="tool-action-title">{splitOpen ? "Exit multi-session view" : "Multi-session view"}</span>
                <span className="tool-action-sub">
                  {splitOpen ? "Return to the focused session" : "Watch up to 3 sessions live side by side"}
                </span>
              </span>
              <ChevronRight size={15} className="tool-action-chev" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
