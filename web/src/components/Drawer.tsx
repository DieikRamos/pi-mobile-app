import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  FolderOpen,
  FolderPlus,
  Inbox,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Connection, SessionSummary, WorkspaceFolder } from "../types";
import type { useBridge } from "../lib/useBridge";
import { baseName, homeShorten, modelLabel } from "../lib/format";
import { HostCard } from "./HostCard";
import { LogoGlyph, Wordmark } from "./Logo";
import { SessionList, sessionTitle } from "./SessionList";
import { FolderPickerSheet } from "./FolderPicker";

type GroupMode = "project" | "folders" | "flat";
const GROUP_KEY = "pi-mobile.drawer.group.v1";

function readGroupMode(): GroupMode {
  try {
    const stored = localStorage.getItem(GROUP_KEY);
    if (stored === "project" || stored === "folders" || stored === "flat") return stored;
  } catch {
    /* localStorage unavailable */
  }
  return "project";
}

function newFolderId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `f-${crypto.randomUUID()}`;
    }
  } catch {
    /* fallback below */
  }
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeFolderName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function Drawer({
  open,
  onClose,
  bridge,
  conn,
  onOpenComputers,
  onNewSession,
  onEndSession,
  variant = "overlay",
}: {
  open: boolean;
  onClose: () => void;
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onOpenComputers: () => void;
  onNewSession: () => void;
  onEndSession: () => void;
  variant?: "overlay" | "sidebar";
}) {
  const {
    state,
    sessions,
    detail,
    selectSession,
    closeSession,
    togglePin,
    toggleArchive,
    saveFolders,
    moveSessionToFolder,
  } = bridge;
  const pinned = state.prefs.pinned;
  const archived = state.prefs.archived;
  const hiddenProjects = state.prefs.hiddenProjects;
  const folders = state.prefs.folders;
  const sessionFolders = state.prefs.sessionFolders;
  const sidebar = variant === "sidebar";
  const [query, setQuery] = useState("");
  const [groupMode, setGroupModeState] = useState<GroupMode>(readGroupMode);
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(new Set());
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [movingSession, setMovingSession] = useState<SessionSummary | null>(null);

  const setGroupMode = (mode: GroupMode) => {
    setGroupModeState(mode);
    try {
      localStorage.setItem(GROUP_KEY, mode);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!open || sidebar) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !movingSession) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, sidebar, movingSession]);

  useEffect(() => {
    setCollapsedProjects(new Set());
  }, [query, groupMode]);

  useEffect(() => {
    if (open || sidebar) return;
    setCreatingFolder(false);
    setNewFolderName("");
    setEditingFolderId(null);
    setEditingFolderName("");
    setFolderError(null);
    setMovingSession(null);
  }, [open, sidebar]);

  const visibleSessions = useMemo(() => {
    const archivedSet = new Set(archived);
    const hiddenSet = new Set(hiddenProjects);
    return sessions.filter((session) => !archivedSet.has(session.id) && !hiddenSet.has(session.cwd));
  }, [sessions, archived, hiddenProjects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleSessions;
    return visibleSessions.filter((session) =>
      [
        sessionTitle(session),
        session.cwd,
        baseName(session.cwd),
        session.preview,
        modelLabel(session.model),
        session.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [visibleSessions, query]);

  const projectGroups = useMemo(() => {
    const map = new Map<string, SessionSummary[]>();
    for (const session of filtered) {
      const key = session.cwd || "";
      const group = map.get(key);
      if (group) group.push(session);
      else map.set(key, [session]);
    }
    const priorityOf = (items: SessionSummary[]) => {
      if (items.some((session) => session.status === "waiting" && !session.offline)) return 0;
      if (items.some((session) => session.status === "running" && !session.offline)) return 1;
      return 2;
    };
    return [...map.entries()]
      .map(([cwd, items]) => ({
        cwd,
        name: baseName(cwd) || "No folder",
        path: homeShorten(cwd) || "—",
        items,
        latest: Math.max(...items.map((session) => session.updatedAt)),
        priority: priorityOf(items),
      }))
      .sort((a, b) => a.priority - b.priority || b.latest - a.latest || a.name.localeCompare(b.name));
  }, [filtered]);

  const folderGroups = useMemo(() => {
    const queryActive = Boolean(query.trim());
    return folders
      .map((folder) => ({
        folder,
        items: filtered.filter((session) => sessionFolders[session.id] === folder.id),
      }))
      .filter((group) => !queryActive || group.items.length > 0);
  }, [folders, filtered, sessionFolders, query]);

  const unfiledSessions = useMemo(() => {
    const validIds = new Set(folders.map((folder) => folder.id));
    return filtered.filter((session) => {
      const folderId = sessionFolders[session.id];
      return !folderId || !validIds.has(folderId);
    });
  }, [filtered, folders, sessionFolders]);

  if (!open && !sidebar) return null;

  const waiting = visibleSessions.filter((session) => session.status === "waiting" && !session.offline).length;
  const running = visibleSessions.filter((session) => session.status === "running" && !session.offline).length;

  const toggleProject = (key: string) => {
    setCollapsedProjects((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const folderNameError = (raw: string, exceptId?: string): string | null => {
    const name = normalizeFolderName(raw);
    if (!name) return "Folder name is required.";
    if (name.length > 60) return "Folder names can be at most 60 characters.";
    if (folders.some((folder) => folder.id !== exceptId && folder.name.toLowerCase() === name.toLowerCase())) {
      return "A folder with that name already exists.";
    }
    return null;
  };

  const persistFolders = async (nextFolders: WorkspaceFolder[], onDone?: () => void) => {
    if (folderBusy) return false;
    setFolderBusy(true);
    setFolderError(null);
    const result = await saveFolders(nextFolders);
    setFolderBusy(false);
    if (!result.ok) {
      setFolderError(result.error || "Could not save folders.");
      return false;
    }
    onDone?.();
    return true;
  };

  const submitNewFolder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (folders.length >= 50) {
      setFolderError("You can create up to 50 folders.");
      return;
    }
    const error = folderNameError(newFolderName);
    if (error) {
      setFolderError(error);
      return;
    }
    const success = await persistFolders([...folders, { id: newFolderId(), name: normalizeFolderName(newFolderName) }], () => {
      setNewFolderName("");
      setCreatingFolder(false);
    });
    if (success) setGroupMode("folders");
  };

  const startRenameFolder = (folder: WorkspaceFolder) => {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
    setFolderError(null);
    setCreatingFolder(false);
  };

  const submitRenameFolder = async (event: React.FormEvent, folder: WorkspaceFolder) => {
    event.preventDefault();
    const error = folderNameError(editingFolderName, folder.id);
    if (error) {
      setFolderError(error);
      return;
    }
    const success = await persistFolders(
      folders.map((item) => (item.id === folder.id ? { ...item, name: normalizeFolderName(editingFolderName) } : item)),
      () => {
        setEditingFolderId(null);
        setEditingFolderName("");
      },
    );
    if (success) setFolderError(null);
  };

  const deleteFolder = async (folder: WorkspaceFolder) => {
    if (folderBusy) return;
    await persistFolders(
      folders.filter((item) => item.id !== folder.id),
      () => {
        if (editingFolderId === folder.id) {
          setEditingFolderId(null);
          setEditingFolderName("");
        }
      },
    );
  };

  const currentFolderIdOf = (session: SessionSummary): string | null => {
    const folderId = sessionFolders[session.id];
    return folderId && folders.some((folder) => folder.id === folderId) ? folderId : null;
  };

  const pickFolderForSession = (folderId: string | null) => {
    if (!movingSession) return;
    const key = movingSession.id;
    setMovingSession(null);
    setFolderError(null);
    void moveSessionToFolder(key, folderId).then((result) => {
      if (!result.ok) setFolderError(result.error || "Could not move session.");
    });
  };

  const renderSessionList = (items: SessionSummary[], allowMove = false) => (
    <SessionList
      sessions={items}
      activeId={state.activeId}
      grouped
      pinnedIds={pinned}
      onTogglePin={(id) => void togglePin(id, !pinned.includes(id))}
      archivedIds={archived}
      onToggleArchive={(id) => void toggleArchive(id, !archived.includes(id))}
      onMoveToFolder={
        allowMove
          ? (id) => {
              const target = sessions.find((session) => session.id === id);
              if (target) setMovingSession(target);
            }
          : undefined
      }
      onSelect={(id) => {
        selectSession(id);
        onClose();
      }}
    />
  );

  const groupIcon =
    groupMode === "flat" ? <ListIcon size={12} aria-hidden="true" /> : <FolderOpen size={12} aria-hidden="true" />;

  const panel = (
    <aside
      className={`drawer ${sidebar ? "desktop-sidebar" : ""}`.trim()}
      role={sidebar ? undefined : "dialog"}
      aria-modal={sidebar ? undefined : true}
      aria-label="Sessions"
    >
      <div className="drawer-head">
        <div className="brand-row small">
          <LogoGlyph size={22} />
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
          onOpenComputers={onOpenComputers}
          compact
        />

        <label className="search-field drawer-search">
          <Search size={14} aria-hidden="true" />
          <input
            className="search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sessions…"
            aria-label="Search sessions"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          {query && (
            <button type="button" className="search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={13} />
            </button>
          )}
        </label>

        <div className="drawer-section-head">
          <span className="drawer-section-title">Sessions</span>
          <div className="drawer-section-tools">
            <label className="drawer-group-select">
              {groupIcon}
              <select
                className="drawer-group-select-input"
                value={groupMode}
                onChange={(event) => setGroupMode(event.target.value as GroupMode)}
                aria-label="Group sessions"
              >
                <option value="project">By project</option>
                <option value="folders">My folders</option>
                <option value="flat">Flat list</option>
              </select>
              <ChevronDown size={12} className="drawer-group-select-chev" aria-hidden="true" />
            </label>
            <span className="count-chip">{visibleSessions.length}</span>
          </div>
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

        {groupMode === "folders" && (
          <div className="drawer-folder-tools">
            <button
              type="button"
              className="drawer-folder-new-btn"
              onClick={() => {
                setCreatingFolder((value) => !value);
                setEditingFolderId(null);
                setFolderError(null);
              }}
              aria-expanded={creatingFolder}
            >
              <FolderPlus size={13} aria-hidden="true" />
              New folder
            </button>
            {folders.length > 0 && (
              <span className="drawer-folder-total">
                {folders.length} {folders.length === 1 ? "folder" : "folders"}
              </span>
            )}
          </div>
        )}

        {groupMode === "folders" && creatingFolder && (
          <form className="drawer-folder-form" onSubmit={(event) => void submitNewFolder(event)}>
            <input
              className="drawer-folder-input"
              value={newFolderName}
              onChange={(event) => {
                setNewFolderName(event.target.value);
                setFolderError(null);
              }}
              placeholder="Folder name"
              aria-label="New folder name"
              maxLength={60}
              autoFocus
            />
            <button
              type="submit"
              className="drawer-folder-form-btn"
              aria-label="Create folder"
              disabled={folderBusy || !newFolderName.trim()}
            >
              <Check size={14} />
            </button>
            <button
              type="button"
              className="drawer-folder-form-btn"
              aria-label="Cancel new folder"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName("");
                setFolderError(null);
              }}
            >
              <X size={14} />
            </button>
          </form>
        )}

        {folderError && (
          <div className="drawer-folder-error" role="alert">
            {folderError}
          </div>
        )}

        {visibleSessions.length > 0 ? (
          filtered.length > 0 ? (
            groupMode === "project" ? (
              <div className="drawer-project-groups">
                {projectGroups.map((group) => {
                  const collapsed = collapsedProjects.has(group.cwd);
                  return (
                    <section key={group.cwd || "no-folder"} className="drawer-project-group">
                      <button
                        type="button"
                        className="drawer-project-head"
                        onClick={() => toggleProject(group.cwd)}
                        aria-expanded={!collapsed}
                        aria-label={`${group.name}, ${group.items.length} ${group.items.length === 1 ? "session" : "sessions"}`}
                      >
                        <ChevronDown
                          size={13}
                          className={`drawer-project-chev ${collapsed ? "collapsed" : ""}`.trim()}
                          aria-hidden="true"
                        />
                        <span className="drawer-project-folder" aria-hidden="true">
                          <FolderOpen size={13} />
                        </span>
                        <span className="drawer-project-text">
                          <span className="drawer-project-name">{group.name}</span>
                          <span className="drawer-project-path">{group.path}</span>
                        </span>
                        <span className="drawer-project-count">{group.items.length}</span>
                      </button>
                      {!collapsed && renderSessionList(group.items)}
                    </section>
                  );
                })}
              </div>
            ) : groupMode === "folders" ? (
              <>
                {folders.length === 0 && (
                  <div className="drawer-folders-hint">
                    Create a folder, then use the folder button on a session to file it. Folders are stored on this
                    computer for all your devices.
                  </div>
                )}
                <div className="drawer-project-groups">
                  {folderGroups.map(({ folder, items }) => {
                    const collapsed = collapsedProjects.has(folder.id);
                    const editing = editingFolderId === folder.id;
                    return (
                      <section key={folder.id} className="drawer-project-group drawer-folder-group">
                        <div className="drawer-folder-head-row">
                          <button
                            type="button"
                            className="drawer-project-head drawer-folder-head"
                            onClick={() => toggleProject(folder.id)}
                            aria-expanded={!collapsed}
                            aria-label={`${folder.name}, ${items.length} ${items.length === 1 ? "session" : "sessions"}`}
                          >
                            <ChevronDown
                              size={13}
                              className={`drawer-project-chev ${collapsed ? "collapsed" : ""}`.trim()}
                              aria-hidden="true"
                            />
                            <span className="drawer-project-folder" aria-hidden="true">
                              <FolderOpen size={13} />
                            </span>
                            <span className="drawer-project-text">
                              <span className="drawer-project-name">{folder.name}</span>
                              <span className="drawer-project-path">{items.length === 0 ? "Empty folder" : "Manual folder"}</span>
                            </span>
                            <span className="drawer-project-count">{items.length}</span>
                          </button>
                          <div className="drawer-folder-actions">
                            <button
                              type="button"
                              className="drawer-folder-action"
                              onClick={() => startRenameFolder(folder)}
                              disabled={folderBusy}
                              aria-label={`Rename folder ${folder.name}`}
                              title="Rename folder"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              type="button"
                              className="drawer-folder-action danger"
                              onClick={() => void deleteFolder(folder)}
                              disabled={folderBusy}
                              aria-label={`Delete folder ${folder.name}`}
                              title="Delete folder (sessions move to Unfiled)"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        {editing && (
                          <form className="drawer-folder-form drawer-folder-rename-form" onSubmit={(event) => void submitRenameFolder(event, folder)}>
                            <input
                              className="drawer-folder-input"
                              value={editingFolderName}
                              onChange={(event) => {
                                setEditingFolderName(event.target.value);
                                setFolderError(null);
                              }}
                              aria-label={`Folder name for ${folder.name}`}
                              maxLength={60}
                              autoFocus
                            />
                            <button
                              type="submit"
                              className="drawer-folder-form-btn"
                              aria-label="Save folder name"
                              disabled={folderBusy || !editingFolderName.trim()}
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              className="drawer-folder-form-btn"
                              aria-label="Cancel renaming folder"
                              onClick={() => {
                                setEditingFolderId(null);
                                setEditingFolderName("");
                                setFolderError(null);
                              }}
                            >
                              <X size={14} />
                            </button>
                          </form>
                        )}
                        {!collapsed &&
                          (items.length > 0 ? (
                            renderSessionList(items, true)
                          ) : (
                            <div className="drawer-folder-empty">
                              No sessions yet. Use the folder button on a session to move it here.
                            </div>
                          ))}
                      </section>
                    );
                  })}

                  {unfiledSessions.length > 0 && (
                    <section className="drawer-project-group drawer-folder-group drawer-unfiled-group">
                      <button
                        type="button"
                        className="drawer-project-head drawer-folder-head"
                        onClick={() => toggleProject("__unfiled__")}
                        aria-expanded={!collapsedProjects.has("__unfiled__")}
                        aria-label={`Unfiled, ${unfiledSessions.length} ${unfiledSessions.length === 1 ? "session" : "sessions"}`}
                      >
                        <ChevronDown
                          size={13}
                          className={`drawer-project-chev ${collapsedProjects.has("__unfiled__") ? "collapsed" : ""}`.trim()}
                          aria-hidden="true"
                        />
                        <span className="drawer-project-folder" aria-hidden="true">
                          <Inbox size={13} />
                        </span>
                        <span className="drawer-project-text">
                          <span className="drawer-project-name">Unfiled</span>
                          <span className="drawer-project-path">Not in a folder</span>
                        </span>
                        <span className="drawer-project-count">{unfiledSessions.length}</span>
                      </button>
                      {!collapsedProjects.has("__unfiled__") && renderSessionList(unfiledSessions, true)}
                    </section>
                  )}
                </div>
              </>
            ) : (
              renderSessionList(filtered)
            )
          ) : (
            <div className="drawer-empty">No sessions match “{query.trim()}”.</div>
          )
        ) : sessions.length > 0 ? (
          <div className="drawer-empty">
            No visible sessions. Restore archived sessions or adjust project visibility from the sessions workspace.
          </div>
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

  const folderPicker = (
    <FolderPickerSheet
      open={Boolean(movingSession)}
      onClose={() => setMovingSession(null)}
      folders={folders}
      currentFolderId={movingSession ? currentFolderIdOf(movingSession) : null}
      sessionName={movingSession ? sessionTitle(movingSession) : ""}
      onPick={pickFolderForSession}
    />
  );

  if (sidebar) {
    return (
      <>
        {panel}
        {folderPicker}
      </>
    );
  }

  return (
    <>
      <div className="drawer-root">
        <div className="scrim" onClick={onClose} />
        {panel}
      </div>
      {folderPicker}
    </>
  );
}
