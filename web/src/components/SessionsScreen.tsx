import { useEffect, useMemo, useState } from "react";
import {
  Download,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  Settings,
  Smartphone,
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
  const androidBrowser = isAndroidBrowser();
  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState("");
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

  const normalizedQuery = query.trim().toLowerCase();

  const visibleSessions = useMemo(() => {
    const list = sessions.filter((session) => {
      const title = session.name?.trim() || baseName(session.cwd) || "Pi session";
      return sessionMatches(session, normalizedQuery, title);
    });
    return list.sort((a, b) => {
      const diff =
        CATEGORY_ORDER.findIndex((item) => item.key === categoryOf(a)) -
        CATEGORY_ORDER.findIndex((item) => item.key === categoryOf(b));
      if (diff !== 0) return diff;
      return b.updatedAt - a.updatedAt;
    });
  }, [sessions, normalizedQuery]);

  const categoryGroups = useMemo(() => {
    return CATEGORY_ORDER.map((category) => ({
      ...category,
      items: visibleSessions.filter((session) => categoryOf(session) === category.key),
    })).filter((group) => group.items.length > 0);
  }, [visibleSessions]);

  const groups = useMemo(() => {
    const map = new Map<string, SavedSession[]>();
    for (const session of dedupedSaved) {
      if (!savedMatches(session, normalizedQuery)) continue;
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
  }, [dedupedSaved, normalizedQuery]);

  const visibleSavedCount = useMemo(
    () => groups.reduce((total, group) => total + group.items.length, 0),
    [groups],
  );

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

  const hasQuery = normalizedQuery.length > 0;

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
          <HostCard conn={conn} hostname={hostname} online={online} onUnpair={onUnpair} compact />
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
            ) : categoryGroups.length === 0 ? (
              <div className="saved-state">No sessions match “{query.trim()}”.</div>
            ) : (
              categoryGroups.map((group) => (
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
                  />
                </div>
              ))
            )}
          </section>

          <section className="sessions-section saved-section">
            <div className="section-head">
              <h2>Recent sessions</h2>
              <span className="count-chip">{hasQuery ? visibleSavedCount : dedupedSaved.length}</span>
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
                {hasQuery
                  ? `No saved sessions match “${query.trim()}”.`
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
    </div>
  );
}
