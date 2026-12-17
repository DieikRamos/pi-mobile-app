import { useEffect, useMemo, useState } from "react";
import { Download, FolderOpen, Loader2, Plus, Smartphone, Terminal, X, Zap } from "lucide-react";
import type { Connection, SavedSession } from "../types";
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
      <div className="empty-orbit">
        <span className="orbit-ring ring-1" />
        <span className="orbit-ring ring-2" />
        <LogoMark size={64} />
      </div>
      <h2>No active sessions</h2>
      <p>Open pi on the computer and the session shows up here instantly.</p>
      <div className="steps">
        <div className="step">
          <span className="step-num">1</span>
          <div className="step-body">
            <div className="step-title">On the computer, run pi</div>
            <code className="step-code">
              <Terminal size={12} /> pi
            </code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">2</span>
          <div className="step-body">
            <div className="step-title">Inside pi, type</div>
            <code className="step-code">
              <Smartphone size={12} /> /mobile
            </code>
          </div>
        </div>
        <div className="step">
          <span className="step-num">3</span>
          <div className="step-body">
            <div className="step-title">The link and code appear in the terminal</div>
            <div className="step-sub">
              Or tap <strong>New session</strong> to start pi right from here, with approvals on your phone.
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
  const androidBrowser = isAndroidBrowser();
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
        setSavedError(result.error || "Could not list saved sessions.");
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
      setSavedError(result.error || "Could not open the session.");
    }
  };

  return (
    <div className="sessions-page">
      <header className="brand-head">
        <div className="brand-row">
          <LogoMark size={42} />
          <Wordmark />
        </div>
        <h1 className="tagline">Your pi, in your pocket.</h1>
      </header>

      <div className="sessions-layout">
        <aside className="sessions-aside">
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
              <span className="new-session-title">New session</span>
              <span className="new-session-sub">Pick a project and run pi from your phone</span>
            </span>
          </button>

          {androidBrowser && (
            <a className="android-app-cta" href={ANDROID_APK_URL} download rel="noopener noreferrer">
              <span className="android-app-cta-icon">
                <Smartphone size={17} />
              </span>
              <span className="android-app-cta-body">
                <span className="android-app-cta-title">Get the Android app</span>
                <span className="android-app-cta-sub">Background alerts, native links and an app icon — direct APK from GitHub.</span>
              </span>
              <span className="android-app-cta-btn">
                <Download size={13} /> APK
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
        </aside>

        <div className="sessions-columns">
          <section className="sessions-section">
            <div className="section-head">
              <h2>Active sessions</h2>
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
              <h2>Saved sessions</h2>
              <span className="count-chip">{saved.length}</span>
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
                No saved sessions yet. Your pi conversations show up here, grouped by folder.
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.cwd || "no-folder"} className="folder-group">
                  <div className="folder-head">
                    <span className="folder-icon">
                      <FolderOpen size={14} />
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
        <span className="foot-dot" /> pi mobile · on the same local network, no cloud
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
