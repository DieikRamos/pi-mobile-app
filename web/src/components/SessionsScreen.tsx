import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  ChevronDown,
  Download,
  FolderOpen,
  Loader2,
  Monitor,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Star,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import type { Connection, SavedSession, SessionSummary } from "../types";
import { LogoMark, Wordmark } from "./Logo";
import { SessionList } from "./SessionList";
import { HostCard } from "./HostCard";
import { NewSessionSheet } from "./NewSessionSheet";
import { SavedSessionCard } from "./SavedSessions";
import { ApprovalInbox, ApprovalInboxButton, pendingApprovalCount } from "./ApprovalInbox";
import { ArchivedSessionsSheet } from "./ArchivedSessions";
import { ProjectsSheet, type ProjectVisibilityItem } from "./ProjectsSheet";
import type { useBridge } from "../lib/useBridge";
import { baseName, homeShorten } from "../lib/format";
import { ANDROID_APK_URL, RELEASES_URL } from "../lib/release";
import { isAndroidBrowser } from "../lib/android";

function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as any).Capacitor?.isNativePlatform?.());
}

export function EmptySessions() {
  return (
    <div className="empty-state">
      <div className="empty-mark">
        <Terminal size={20} />
      </div>
      <h2>No active sessions</h2>
      <p>Open pi on the computer and the session shows up here instantly.</p>
      <div className="steps">
        <div className="step">
          <span className="step-num">1</span>
          <div className="step-body">
            <div className="step-title">On the computer, run pi</div>
            <code className="step-code">$ pi</code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">2</span>
          <div className="step-body">
            <div className="step-title">Inside pi, type</div>
            <code className="step-code">/mobile</code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">3</span>
          <div className="step-body">
            <div className="step-title">The link and code appear in the terminal</div>
            <div className="step-sub">
              Or tap <strong>New session</strong> to start pi from here, with approvals on your phone.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function matchesQuery(value: string, query: string): boolean {
  return value.toLowerCase().includes(query);
}

function sessionMatches(session: SessionSummary, query: string, title: string): boolean {
  if (!query) return true;
  return matchesQuery(
    [title, session.cwd, session.preview, session.model?.name, session.model?.id, session.status]
      .filter(Boolean)
      .join(" "),
    query,
  );
}

function savedMatches(session: SavedSession, query: string): boolean {
  if (!query) return true;
  return matchesQuery(
    [session.name, session.cwd, session.preview, session.model?.name, session.model?.id].filter(Boolean).join(" "),
    query,
  );
}

function categoryOf(session: SessionSummary): "attention" | "running" | "ready" | "sleeping" | "offline" {
  if (session.offline) return "offline";
  if (session.sleeping) return "sleeping";
  if (session.status === "waiting") return "attention";
  if (session.status === "running") return "running";
  return "ready";
}

const CATEGORY_ORDER: Array<{ key: ReturnType<typeof categoryOf>; label: string }> = [
  { key: "attention", label: "Needs attention" },
  { key: "running", label: "Running" },
  { key: "ready", label: "Ready" },
  { key: "sleeping", label: "Sleeping" },
  { key: "offline", label: "Offline" },
];

export function SessionsScreen({
  bridge,
  conn,
  onOpenComputers,
}: {
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onOpenComputers: () => void;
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
    togglePin,
    toggleArchive,
    setProjectHidden,
    respondDialog,
  } = bridge;
  const online = state.phase === "online";
  const hostname = sessions[0]?.hostname || state.hostname;
  const androidBrowser = isAndroidBrowser();
  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<SavedSession[]>([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [resumingPath, setResumingPath] = useState<string | null>(null);
  const pinned = state.prefs.pinned;
  const pinnedSet = useMemo(() => new Set(pinned), [pinned]);
  const archived = state.prefs.archived;
  const archivedSet = useMemo(() => new Set(archived), [archived]);
  const hiddenProjects = state.prefs.hiddenProjects;
  const hiddenSet = useMemo(() => new Set(hiddenProjects), [hiddenProjects]);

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
        setSavedError(result.error || "Could not list saved sessions.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [listSavedSessions, liveKey, state.phase]);

  // A saved session that is also a live session belongs in the live list only.
  const dedupedSaved = useMemo(() => {
    const liveIds = new Set(sessions.map((session) => session.id));
    return saved.filter((session) => {
      if (session.liveSessionId && liveIds.has(session.liveSessionId)) return false;
      if (session.live && liveIds.has(session.id)) return false;
      return true;
    });
  }, [saved, sessions]);

  const allProjects = useMemo<ProjectVisibilityItem[]>(() => {
    const map = new Map<string, ProjectVisibilityItem>();
    for (const session of sessions) {
      if (!session.cwd) continue;
      const item = map.get(session.cwd);
      if (item) item.count += 1;
      else map.set(session.cwd, { path: session.cwd, name: baseName(session.cwd) || session.cwd, count: 1 });
    }
    for (const session of dedupedSaved) {
      if (!session.cwd) continue;
      const item = map.get(session.cwd);
      if (item) item.count += 1;
      else map.set(session.cwd, { path: session.cwd, name: baseName(session.cwd) || session.cwd, count: 1 });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [sessions, dedupedSaved]);

  const visibleProjects = useMemo(
    () => allProjects.filter((project) => !hiddenSet.has(project.path)),
    [allProjects, hiddenSet],
  );

  const selectedProject =
    projectFilter !== "all" && visibleProjects.some((project) => project.path === projectFilter)
      ? projectFilter
      : "all";
  const selectedProjectName = visibleProjects.find((project) => project.path === selectedProject)?.name || "";
  const normalizedQuery = query.trim().toLowerCase();
  const hasQuery = normalizedQuery.length > 0;
  const hasProjectFilter = selectedProject !== "all";

  const matchesProject = (cwd?: string) => selectedProject === "all" || cwd === selectedProject;

  const archivedLive = useMemo(
    () => sessions.filter((session) => archivedSet.has(session.id) && !hiddenSet.has(session.cwd)),
    [sessions, archivedSet, hiddenSet],
  );

  const archivedSaved = useMemo(
    () =>
      dedupedSaved.filter(
        (session) => archivedSet.has(session.liveSessionId || session.id) && !hiddenSet.has(session.cwd),
      ),
    [dedupedSaved, archivedSet, hiddenSet],
  );

  const archivedCount = archivedLive.length + archivedSaved.length;
  const hasHiddenOrArchived = archivedCount > 0 || hiddenProjects.length > 0;

  const visibleSessions = useMemo(() => {
    const list = sessions.filter((session) => {
      if (archivedSet.has(session.id) || hiddenSet.has(session.cwd)) return false;
      const title = session.name?.trim() || baseName(session.cwd) || "Pi session";
      return matchesProject(session.cwd) && sessionMatches(session, normalizedQuery, title);
    });
    return list.sort((a, b) => {
      const diff =
        CATEGORY_ORDER.findIndex((item) => item.key === categoryOf(a)) -
        CATEGORY_ORDER.findIndex((item) => item.key === categoryOf(b));
      if (diff !== 0) return diff;
      return b.updatedAt - a.updatedAt;
    });
  }, [sessions, archivedSet, hiddenSet, normalizedQuery, selectedProject]);

  const pinnedLive = useMemo(
    () => visibleSessions.filter((session) => pinnedSet.has(session.id)),
    [visibleSessions, pinnedSet],
  );

  const categoryGroups = useMemo(() => {
    return CATEGORY_ORDER.map((category) => ({
      ...category,
      items: visibleSessions.filter((session) => !pinnedSet.has(session.id) && categoryOf(session) === category.key),
    })).filter((group) => group.items.length > 0);
  }, [visibleSessions, pinnedSet]);

  const visibleSaved = useMemo(
    () =>
      dedupedSaved.filter((session) => {
        const key = session.liveSessionId || session.id;
        if (archivedSet.has(key) || hiddenSet.has(session.cwd)) return false;
        return savedMatches(session, normalizedQuery) && matchesProject(session.cwd);
      }),
    [dedupedSaved, archivedSet, hiddenSet, normalizedQuery, selectedProject],
  );

  const pinnedSaved = useMemo(
    () => visibleSaved.filter((session) => pinnedSet.has(session.liveSessionId || session.id)),
    [visibleSaved, pinnedSet],
  );

  const unpinnedSaved = useMemo(
    () => visibleSaved.filter((session) => !pinnedSet.has(session.liveSessionId || session.id)),
    [visibleSaved, pinnedSet],
  );

  const groups = useMemo(() => {
    const map = new Map<string, SavedSession[]>();
    for (const session of unpinnedSaved) {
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
  }, [unpinnedSaved]);

  const visibleSavedCount = useMemo(
    () => groups.reduce((total, group) => total + group.items.length, 0),
    [groups],
  );
  const pendingCount = pendingApprovalCount(sessions);
  const hasFilteredSavedOut = dedupedSaved.some((session) => {
    const key = session.liveSessionId || session.id;
    return archivedSet.has(key) || hiddenSet.has(session.cwd);
  });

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
      setSavedError(result.error || "Could not open the session.");
    }
  };

  const archiveSession = (key: string) => {
    void toggleArchive(key, !archivedSet.has(key));
  };

  return (
    <div className="sessions-page">
      <header className="workspace-head">
        <div className="brand-row">
          <LogoMark size={28} />
          <Wordmark />
        </div>
        <div className="workspace-head-actions">
          <button
            type="button"
            className="computer-switch-btn"
            onClick={onOpenComputers}
            aria-label="Computers"
            title="Switch computer"
          >
            <Monitor size={14} aria-hidden="true" />
            <span className="computer-switch-name">{hostname || "Computer"}</span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn archive-trigger"
            onClick={() => setArchivedOpen(true)}
            aria-label={archivedCount > 0 ? `Archived sessions, ${archivedCount}` : "Archived sessions"}
            title={archivedCount > 0 ? `Archived sessions · ${archivedCount}` : "Archived sessions"}
          >
            <Archive size={17} />
            {archivedCount > 0 && (
              <span className="inbox-badge archive-badge" aria-hidden="true">
                {archivedCount > 9 ? "9+" : archivedCount}
              </span>
            )}
          </button>
          <ApprovalInboxButton count={pendingCount} onClick={() => setInboxOpen(true)} />
          <button
            type="button"
            className="icon-btn"
            aria-label="Settings"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((value) => !value)}
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {settingsOpen && (
        <section className="settings-panel" aria-label="Connection settings">
          <HostCard conn={conn} hostname={hostname} online={online} onOpenComputers={onOpenComputers} compact />
          <div className="settings-panel-note">
            Sessions keep running on your computer even if this device disconnects.
          </div>
        </section>
      )}

      <div className="sessions-layout">
        <aside className="sessions-aside">
          <div className="aside-top">
            <div className="page-title-row">
              <h1 className="page-title">Sessions</h1>
              <button
                type="button"
                className="new-session-btn"
                onClick={() => setNewOpen(true)}
                disabled={!online}
              >
                <Plus size={15} />
                <span className="new-session-title">New session</span>
              </button>
            </div>

            <label className="search-field">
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
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <div className="project-controls">
              <label className="project-filter">
                <FolderOpen size={14} aria-hidden="true" />
                <select
                  className="project-select"
                  value={selectedProject}
                  onChange={(event) => setProjectFilter(event.target.value)}
                  aria-label="Filter by project"
                >
                  <option value="all">All projects</option>
                  {visibleProjects.map((project) => (
                    <option key={project.path} value={project.path}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="project-filter-chev" aria-hidden="true" />
              </label>
              <button
                type="button"
                className="icon-btn project-visibility-btn"
                onClick={() => setProjectsOpen(true)}
                aria-label={
                  hiddenProjects.length > 0
                    ? `Choose visible projects, ${hiddenProjects.length} hidden`
                    : "Choose visible projects"
                }
                title="Choose visible projects"
              >
                <SlidersHorizontal size={16} />
                {hiddenProjects.length > 0 && (
                  <span className="inbox-badge project-hidden-badge" aria-hidden="true">
                    {hiddenProjects.length > 9 ? "9+" : hiddenProjects.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="aside-connection">
            {androidBrowser && (
              <a className="android-app-cta" href={ANDROID_APK_URL} download rel="noopener noreferrer">
                <span className="android-app-cta-icon">
                  <Smartphone size={16} />
                </span>
                <span className="android-app-cta-body">
                  <span className="android-app-cta-title">Get the Android app</span>
                  <span className="android-app-cta-sub">Background alerts, native links and an app icon.</span>
                </span>
                <span className="android-app-cta-btn">
                  <Download size={12} /> APK
                </span>
              </a>
            )}

            {state.endedNotice && (
              <div className="notice notice-neutral" role="status">
                <Zap size={15} />
                <span>{state.endedNotice}</span>
                <button type="button" className="notice-close" aria-label="Dismiss notice" onClick={dismissNotice}>
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        </aside>

        <div className="sessions-columns">
          <section className="sessions-section active-section">
            <h2 className="sr-only">Active sessions</h2>

            {sessions.length === 0 ? (
              <EmptySessions />
            ) : pinnedLive.length === 0 && pinnedSaved.length === 0 && categoryGroups.length === 0 ? (
              <div className="saved-state">
                {hasQuery
                  ? `No sessions match “${query.trim()}”.`
                  : hasProjectFilter
                    ? `No sessions in ${selectedProjectName}.`
                    : hasHiddenOrArchived
                      ? "No visible sessions. Restore archived sessions or adjust project visibility."
                      : "No active sessions."}
              </div>
            ) : (
              <>
                {(pinnedLive.length > 0 || pinnedSaved.length > 0) && (
                  <div className="session-group group-pinned">
                    <div className="group-head">
                      <Star size={11} aria-hidden="true" />
                      <span className="group-label">Pinned</span>
                      <span className="group-count">{pinnedLive.length + pinnedSaved.length}</span>
                    </div>
                    <div className="pinned-list">
                      {pinnedLive.length > 0 && (
                        <SessionList
                          sessions={pinnedLive}
                          activeId={state.activeId}
                          onSelect={selectSession}
                          grouped
                          pinnedIds={pinned}
                          onTogglePin={(id) => void togglePin(id, !pinnedSet.has(id))}
                          archivedIds={archived}
                          onToggleArchive={archiveSession}
                        />
                      )}
                      {pinnedSaved.map((session) => {
                        const pinKey = session.liveSessionId || session.id;
                        return (
                          <SavedSessionCard
                            key={session.path}
                            session={session}
                            active={state.activeId === session.liveSessionId || state.activeId === session.id}
                            busy={resumingPath === session.path}
                            disabled={Boolean(resumingPath) && resumingPath !== session.path}
                            pinned
                            onTogglePin={() => void togglePin(pinKey, !pinnedSet.has(pinKey))}
                            onToggleArchive={() => archiveSession(pinKey)}
                            onOpen={() => void openSaved(session)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {categoryGroups.map((group) => (
                  <div key={group.key} className={`session-group group-${group.key}`}>
                    <div className="group-head">
                      <span className="group-label">{group.label}</span>
                      <span className="group-count">{group.items.length}</span>
                    </div>
                    <SessionList
                      sessions={group.items}
                      activeId={state.activeId}
                      onSelect={selectSession}
                      grouped
                      pinnedIds={pinned}
                      onTogglePin={(id) => void togglePin(id, !pinnedSet.has(id))}
                      archivedIds={archived}
                      onToggleArchive={archiveSession}
                    />
                  </div>
                ))}
              </>
            )}
          </section>

          <section className="sessions-section saved-section">
            <div className="section-head">
              <h2>Recent sessions</h2>
              <span className="count-chip">{visibleSavedCount}</span>
            </div>

            {savedError && (
              <div className="pairing-error" role="alert">
                <span>{savedError}</span>
              </div>
            )}

            {savedLoading ? (
              <div className="saved-state">
                <Loader2 size={15} className="spin" /> Loading saved sessions…
              </div>
            ) : groups.length === 0 ? (
              <div className="saved-state">
                {hasProjectFilter
                  ? `No saved sessions in ${selectedProjectName}.`
                  : hasQuery
                    ? `No saved sessions match “${query.trim()}”.`
                    : pinnedSaved.length > 0
                      ? "All saved sessions are pinned above."
                      : hasFilteredSavedOut
                        ? "No saved sessions to show. Restore archived sessions or adjust project visibility."
                        : "No saved sessions yet. Your pi conversations show up here, grouped by folder."}
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.cwd || "no-folder"} className="folder-group">
                  <div className="folder-head">
                    <span className="folder-icon">
                      <FolderOpen size={13} />
                    </span>
                    <span className="folder-info">
                      <span className="folder-name">{baseName(group.cwd) || "No folder"}</span>
                      <span className="folder-path">{homeShorten(group.cwd) || "—"}</span>
                    </span>
                    <span className="folder-count">{group.items.length}</span>
                  </div>
                  <div className="saved-list">
                    {group.items.map((session) => {
                      const pinKey = session.liveSessionId || session.id;
                      return (
                        <SavedSessionCard
                          key={session.path}
                          session={session}
                          active={state.activeId === session.liveSessionId || state.activeId === session.id}
                          busy={resumingPath === session.path}
                          disabled={Boolean(resumingPath) && resumingPath !== session.path}
                          pinned={pinnedSet.has(pinKey)}
                          onTogglePin={() => void togglePin(pinKey, !pinnedSet.has(pinKey))}
                          onToggleArchive={() => archiveSession(pinKey)}
                          onOpen={() => void openSaved(session)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>

      <footer className="sessions-foot">
        <button
          type="button"
          className="connection-footer"
          onClick={() => setSettingsOpen((value) => !value)}
          aria-expanded={settingsOpen}
          title="Connection settings"
        >
          <span className={`status-dot status-${online ? "ready" : "offline"}`} aria-hidden="true" />
          <span>{online ? `Connected to ${hostname || "your pi"}` : "Reconnecting to pi"}</span>
        </button>
        <span className="foot-local">Local-first · no cloud</span>
        {!isNativeShell() && !androidBrowser && (
          <a className="apk-link small" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
            Download Android APK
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

      <ApprovalInbox
        open={inboxOpen}
        onClose={() => setInboxOpen(false)}
        sessions={sessions}
        respondDialog={respondDialog}
        onOpenSession={(sessionId) => {
          setInboxOpen(false);
          selectSession(sessionId);
        }}
      />

      <ArchivedSessionsSheet
        open={archivedOpen}
        onClose={() => setArchivedOpen(false)}
        live={archivedLive}
        saved={archivedSaved}
        archivedIds={archived}
        onRestore={(key) => void toggleArchive(key, false)}
        onOpenLive={(sessionId) => {
          setArchivedOpen(false);
          selectSession(sessionId);
        }}
        onOpenSaved={(session) => {
          setArchivedOpen(false);
          void openSaved(session);
        }}
        activeId={state.activeId}
        resumingPath={resumingPath}
      />

      <ProjectsSheet
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        projects={allProjects}
        hiddenProjects={hiddenProjects}
        onSetHidden={(path, hidden) => setProjectHidden(path, hidden)}
      />
    </div>
  );
}
