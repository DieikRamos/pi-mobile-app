import { useEffect } from "react";
import { Check, FolderOpen, Inbox, X } from "lucide-react";
import type { WorkspaceFolder } from "../types";

export function FolderPickerSheet({
  open,
  onClose,
  folders,
  currentFolderId,
  sessionName,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  folders: WorkspaceFolder[];
  currentFolderId: string | null;
  sessionName: string;
  onPick: (folderId: string | null) => void;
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

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet folder-picker-sheet" role="dialog" aria-modal="true" aria-label="Move session to folder">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Move to folder</h2>
            <p>Choose a manual folder for “{sessionName}”. Folders only organize the sidebar; sessions keep running.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body folder-picker-body">
          <div className="folder-picker-list">
            <button
              type="button"
              className={`folder-picker-row ${currentFolderId === null ? "active" : ""}`.trim()}
              onClick={() => {
                onClose();
                onPick(null);
              }}
              aria-pressed={currentFolderId === null}
            >
              <span className="folder-picker-icon" aria-hidden="true">
                <Inbox size={15} />
              </span>
              <span className="folder-picker-text">
                <span className="folder-picker-name">Unfiled</span>
                <span className="folder-picker-meta">No manual folder</span>
              </span>
              {currentFolderId === null && <Check size={15} className="folder-picker-check" aria-hidden="true" />}
            </button>
            {folders.map((folder) => {
              const active = currentFolderId === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  className={`folder-picker-row ${active ? "active" : ""}`.trim()}
                  onClick={() => {
                    onClose();
                    onPick(folder.id);
                  }}
                  aria-pressed={active}
                >
                  <span className="folder-picker-icon" aria-hidden="true">
                    <FolderOpen size={15} />
                  </span>
                  <span className="folder-picker-text">
                    <span className="folder-picker-name">{folder.name}</span>
                    <span className="folder-picker-meta">Manual folder</span>
                  </span>
                  {active && <Check size={15} className="folder-picker-check" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          {folders.length === 0 && (
            <div className="folder-picker-hint">
              No manual folders yet. Close this sheet, create one with <strong>New folder</strong> in My folders, then move
              this session.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
