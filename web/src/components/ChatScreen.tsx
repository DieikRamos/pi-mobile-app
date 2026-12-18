import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, Columns2, GitBranch, LayoutGrid, Loader2, MoreHorizontal, PanelLeft, PanelRight, X } from "lucide-react";
import type { CommandInfo, Connection, PromptImage, SessionSummary } from "../types";
import type { useBridge } from "../lib/useBridge";
import { BUILTIN_COMMANDS, THINKING_DESCRIPTIONS, THINKING_LEVELS, mergeCommands } from "../lib/commands";
import { baseName, homeShorten, modelLabel } from "../lib/format";
import { ChoiceSheet } from "./ChoiceSheet";
import { Composer } from "./Composer";
import { DialogPrompt } from "./DialogPrompt";
import { Drawer } from "./Drawer";
import { MessageList } from "./MessageList";
import { NewSessionSheet } from "./NewSessionSheet";
import { SavedSessionsSheet } from "./SavedSessions";
import { sessionTitle } from "./SessionList";
import { SessionDetailsPanel, SessionDetailsSheet } from "./SessionDetails";
import { LogoGlyph } from "./Logo";
import { ApprovalInbox, ApprovalInboxButton, pendingApprovalCount } from "./ApprovalInbox";
import { GitChangesSheet } from "./GitChanges";
import { SessionPane, SplitViewSheet } from "./SplitView";
import { SessionToolsSheet } from "./SessionToolsSheet";

type ModelOption = { provider: string; id: string; name: string; reasoning?: boolean };

// Slash commands handled by the app itself; they never carry image attachments.
const APP_COMMANDS = new Set(["resume", "new", "model", "thinking", "compact", "name", "abort", "stop"]);

function useMediaQuery(queryText: string): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(queryText).matches;
  });
  useEffect(() => {
    const query = window.matchMedia(queryText);
    const onChange = () => setMatches(query.matches);
    onChange();
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, [queryText]);
  return matches;
}

function useIsDesktop(): boolean {
  return useMediaQuery("(min-width: 1000px)");
}

export function ChatScreen({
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
    detail,
    watchedDetails,
    sendPrompt,
    abort,
    endSession,
    respondDialog,
    createSession,
    listProjects,
    selectSession,
    listCommands,
    listModels,
    setModel,
    setThinkingLevel,
    setSessionName,
    compact,
    listFiles,
    listSavedSessions,
    resumeSession,
    togglePin,
    getGitDiff,
    watchSessions,
  } = bridge;
  const isDesktop = useIsDesktop();
  const isWide = useMediaQuery("(min-width: 1400px)");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(() => isWide);
  const [detailsSheetOpen, setDetailsSheetOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [splitIds, setSplitIds] = useState<string[]>([]);
  const [commands, setCommands] = useState<CommandInfo[]>(BUILTIN_COMMANDS);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [thinkingError, setThinkingError] = useState<string | null>(null);
  const [pickBusy, setPickBusy] = useState<string | null>(null);
  const [nearBottom, setNearBottom] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);

  const summary = detail || sessions.find((session) => session.id === state.activeId) || null;
  const title = summary ? sessionTitle(summary) : "Session";
  const model = modelLabel(summary?.model);
  const cwd = homeShorten(summary?.cwd);
  const project = baseName(summary?.cwd);
  const status = detail?.status || summary?.status || "idle";
  const sleeping = Boolean(detail?.sleeping ?? summary?.sleeping);
  const online = state.phase === "online";
  const statusLabel = !online
    ? "reconnecting"
    : sleeping
      ? "sleeping"
      : status === "running"
        ? "running"
        : status === "waiting"
          ? "waiting"
          : "idle";
  const statusClass = !online ? "offline" : sleeping ? "sleeping" : status;

  const scrollToBottom = (smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    nearBottomRef.current = true;
    setNearBottom(true);
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 90;
    nearBottomRef.current = near;
    setNearBottom(near);
  };

  useEffect(() => {
    if (nearBottomRef.current) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [detail?.messages, detail?.status, detail?.toolRuns]);

  useEffect(() => {
    nearBottomRef.current = true;
    setNearBottom(true);
    setDetailsSheetOpen(false);
  }, [state.activeId]);

  useEffect(() => {
    setDetailsOpen(isWide);
  }, [isWide]);

  useEffect(() => {
    if (isDesktop) setDetailsSheetOpen(false);
  }, [isDesktop]);

  const sessionIdsKey = sessions.map((session) => session.id).sort().join("|");
  const inboxCount = pendingApprovalCount(sessions);
  const paneSessions = splitOpen
    ? (splitIds
        .map((id) => sessions.find((session) => session.id === id))
        .filter(Boolean) as SessionSummary[])
    : [];

  useEffect(() => {
    if (!splitOpen || !state.activeId) return;
    setSplitIds((prev) => {
      const active = state.activeId!;
      if (prev[0] === active && prev.includes(active)) return prev;
      return [active, ...prev.filter((id) => id !== active)].slice(0, 3);
    });
  }, [splitOpen, state.activeId]);

  useEffect(() => {
    if (!splitOpen || sessions.length === 0) return;
    const valid = splitIds.filter((id) => sessions.some((session) => session.id === id));
    if (valid.length === splitIds.length) return;
    if (valid.length < 2) {
      setSplitIds([]);
      setSplitOpen(false);
      return;
    }
    setSplitIds(valid);
  }, [splitOpen, sessionIdsKey, splitIds]);

  useEffect(() => {
    if (!splitOpen) {
      watchSessions([]);
      return;
    }
    const ids = splitIds.filter(
      (id) => id !== state.activeId && sessions.some((session) => session.id === id),
    );
    watchSessions(ids);
  }, [splitOpen, splitIds.join("|"), state.activeId, sessionIdsKey, watchSessions]);

  useEffect(() => {
    return () => {
      watchSessions([]);
    };
  }, [watchSessions]);

  const openSplitPicker = () => {
    if (sessions.length < 2) return;
    setSplitPickerOpen(true);
  };

  const applySplit = (ids: string[]) => {
    const active = state.activeId;
    const unique = [...new Set(([active, ...ids].filter(Boolean) as string[]))].slice(0, 3);
    setSplitPickerOpen(false);
    if (unique.length < 2) return;
    setSplitIds(unique);
    setSplitOpen(true);
  };

  const exitSplit = () => {
    setSplitOpen(false);
    setSplitIds([]);
  };

  const removePane = (id: string) => {
    const next = splitIds.filter((value) => value !== id);
    if (next.length < 2) {
      exitSplit();
      return;
    }
    setSplitIds(next);
    if (id === state.activeId && next[0]) selectSession(next[0]);
  };

  const focusPane = (id: string) => {
    if (id !== state.activeId) selectSession(id);
  };

  // Command catalog for the current session (pi commands + built-in app shortcuts).
  useEffect(() => {
    if (!detail?.id) {
      setCommands(BUILTIN_COMMANDS);
      return;
    }
    let cancelled = false;
    void listCommands().then((result) => {
      if (cancelled) return;
      const fetched = result.ok ? result.commands : [];
      setCommands(mergeCommands(BUILTIN_COMMANDS, fetched));
    });
    return () => {
      cancelled = true;
    };
  }, [detail?.id, listCommands]);

  // Model list is loaded when the picker opens.
  useEffect(() => {
    if (!modelOpen) return;
    let cancelled = false;
    setModelsLoading(true);
    setModelsError(null);
    void listModels().then((result) => {
      if (cancelled) return;
      setModelsLoading(false);
      if (result.ok) setModels(result.models);
      else setModelsError(result.error || "Could not list models.");
    });
    return () => {
      cancelled = true;
    };
  }, [modelOpen, listModels]);

  const pickModel = async (key: string) => {
    const selected = models.find((item) => `${item.provider}/${item.id}` === key);
    if (!selected) return;
    setPickBusy(key);
    setModelsError(null);
    const result = await setModel(selected);
    setPickBusy(null);
    if (result.ok) setModelOpen(false);
    else setModelsError(result.error || "Could not change the model.");
  };

  const pickThinking = async (level: string) => {
    setPickBusy(level);
    setThinkingError(null);
    const result = await setThinkingLevel(level);
    setPickBusy(null);
    if (result.ok) setThinkingOpen(false);
    else setThinkingError(result.error || "Could not adjust reasoning.");
  };

  // Slash commands that the app handles itself; everything else goes to pi.
  const handleSend = useCallback(
    async (text: string, images: PromptImage[] = []): Promise<{ ok: boolean; error?: string }> => {
      const match = /^\/([a-zA-Z0-9_:-]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
      if (!match) return sendPrompt(text, images);
      const name = match[1].toLowerCase();
      const args = (match[2] || "").trim();
      if (images.length > 0) {
        if (APP_COMMANDS.has(name)) {
          return { ok: false, error: "Remove the images to use this command" };
        }
        return sendPrompt(text, images);
      }
      switch (name) {
        case "resume":
          setSavedOpen(true);
          return { ok: true };
        case "new": {
          const folder = detail?.cwd || summary?.cwd;
          if (!folder) return { ok: false, error: "Session has no working folder set" };
          const result = await createSession(folder, args || undefined);
          if (!result.ok || !result.sessionId) {
            return { ok: false, error: result.error || "Could not start the session" };
          }
          selectSession(result.sessionId);
          return { ok: true };
        }
        case "model":
          setModelsError(null);
          setModelOpen(true);
          return { ok: true };
        case "thinking": {
          if (!args) {
            setThinkingError(null);
            setThinkingOpen(true);
            return { ok: true };
          }
          const level = args.toLowerCase();
          if (!(THINKING_LEVELS as readonly string[]).includes(level)) {
            return { ok: false, error: `Invalid level. Use: ${THINKING_LEVELS.join(", ")}` };
          }
          return setThinkingLevel(level);
        }
        case "compact":
          return compact(args || undefined);
        case "name": {
          if (!args) return { ok: false, error: "Use /name <name>" };
          return setSessionName(args);
        }
        case "abort":
        case "stop": {
          await abort();
          return { ok: true };
        }
        default:
          return sendPrompt(text);
      }
    },
    [abort, compact, createSession, detail?.cwd, selectSession, sendPrompt, setSessionName, setThinkingLevel, summary?.cwd],
  );

  const modelItems = models.map((item) => ({
    key: `${item.provider}/${item.id}`,
    label: item.name,
    sub: `${item.provider} · ${item.id}${item.reasoning ? " · reasoning" : ""}`,
    selected: Boolean(detail?.model && detail.model.provider === item.provider && detail.model.id === item.id),
  }));

  const thinkingItems = THINKING_LEVELS.map((level) => ({
    key: level,
    label: level,
    sub: THINKING_DESCRIPTIONS[level],
    selected: (detail?.thinkingLevel || "").toLowerCase() === level,
  }));

  return (
    <div className="chat-shell">
      {isDesktop && (
        <Drawer
          variant="sidebar"
          open
          onClose={() => setDrawerOpen(false)}
          bridge={bridge}
          conn={conn}
          onOpenComputers={onOpenComputers}
          onNewSession={() => setNewOpen(true)}
          onEndSession={async () => {
            if (!state.activeId) return;
            await endSession(state.activeId);
            setDrawerOpen(false);
          }}
        />
      )}
      <main className="chat-main">
      <header className="topbar">
        <div className="topbar-inner">
          {!isDesktop && (
            <button type="button" className="icon-btn" onClick={() => setDrawerOpen(true)} aria-label="Open sessions">
              <PanelLeft size={18} />
            </button>
          )}
          <div className="topbar-title">
            <div className="topbar-name">{title}</div>
            <div className="topbar-sub">{[project, model].filter(Boolean).join(" · ") || "pi"}</div>
          </div>
          <div className="topbar-actions">
            <div className={`status-pill status-${statusClass}`} title={statusLabel}>
              <span className={`status-dot status-${statusClass}`} aria-hidden="true" />
              <span>{statusLabel}</span>
            </div>
            {isDesktop ? (
              <>
                <ApprovalInboxButton count={inboxCount} onClick={() => setInboxOpen(true)} />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Git changes"
                  title="Git changes"
                  onClick={() => setGitOpen(true)}
                  disabled={!summary}
                >
                  <GitBranch size={17} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${splitOpen ? "active" : ""}`.trim()}
                  aria-label="Multi-session view"
                  aria-pressed={splitOpen}
                  title={splitOpen ? "Exit multi-session view" : "Multi-session view"}
                  disabled={sessions.length < 2 && !splitOpen}
                  onClick={() => {
                    if (splitOpen) exitSplit();
                    else openSplitPicker();
                  }}
                >
                  <Columns2 size={17} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className="icon-btn"
                aria-label="Session tools"
                title="Session tools"
                onClick={() => setToolsOpen(true)}
              >
                <MoreHorizontal size={18} />
              </button>
            )}
            <button
              type="button"
              className={`icon-btn topbar-details-btn ${isDesktop && detailsOpen && !splitOpen ? "active" : ""}`.trim()}
              aria-label="Session details"
              aria-pressed={isDesktop ? detailsOpen && !splitOpen : detailsSheetOpen}
              title="Session details"
              onClick={() => {
                if (isDesktop) {
                  if (splitOpen) {
                    exitSplit();
                    setDetailsOpen(true);
                  } else {
                    setDetailsOpen((value) => !value);
                  }
                } else {
                  setDetailsSheetOpen(true);
                }
              }}
            >
              <PanelRight size={17} />
            </button>
          </div>
        </div>
      </header>

      {!online && (
        <div className="conn-banner" role="status">
          <Loader2 size={13} className="spin" /> Reconnecting to pi — sessions keep running on your computer.
        </div>
      )}

      {splitOpen ? (
        <div className="split-board">
          <div className="split-bar">
            <span className="split-bar-title">
              <Columns2 size={14} /> <span>Multi-session view</span>
              <span className="count-chip">{paneSessions.length}</span>
            </span>
            <div className="split-bar-actions">
              <button type="button" className="ghost-btn split-choose-btn" onClick={openSplitPicker}>
                <LayoutGrid size={14} /> Choose sessions
              </button>
              <button
                type="button"
                className="icon-btn split-exit-btn"
                onClick={exitSplit}
                aria-label="Exit multi-session view"
                title="Exit multi-session view"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div className={`split-panes count-${Math.max(2, paneSessions.length)}`}>
            {paneSessions.map((session) => (
              <SessionPane
                key={session.id}
                summary={session}
                detail={session.id === state.activeId ? detail : watchedDetails[session.id] || null}
                focused={session.id === state.activeId}
                canClose={paneSessions.length > 1}
                onFocus={() => focusPane(session.id)}
                onClose={() => removePane(session.id)}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="messages-region">
          <div className="messages" ref={scrollRef} onScroll={handleScroll}>
            <div className="messages-inner">
              {detail ? (
                <MessageList detail={detail} />
              ) : (
                <div className="session-loading">
                  <LogoGlyph size={24} />
                  <span><Loader2 className="spin" size={13} /> Loading session…</span>
                </div>
              )}
            </div>
          </div>

          {!nearBottom && (
            <button type="button" className="jump-btn" onClick={() => scrollToBottom(true)}>
              <ArrowDown size={15} /> Jump to latest
            </button>
          )}
        </div>
      )}

      <Composer
        status={status}
        onSend={handleSend}
        onAbort={abort}
        commands={commands}
        onFiles={listFiles}
        model={model}
        thinkingLevel={detail?.thinkingLevel || summary?.thinkingLevel}
        onPickModel={() => {
          setModelsError(null);
          setModelOpen(true);
        }}
        onPickThinking={() => {
          setThinkingError(null);
          setThinkingOpen(true);
        }}
      />

      {state.toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {state.toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              {toast.message}
            </div>
          ))}
        </div>
      )}

      {detail?.uiPrompt?.requestId && (
        <DialogPrompt
          prompt={detail.uiPrompt as NonNullable<typeof detail.uiPrompt> & { requestId: string }}
          sessionName={title}
          cwd={cwd}
          onRespond={(response) => respondDialog(detail.id, detail.uiPrompt!.requestId!, response)}
        />
      )}

      </main>

      {isDesktop && detailsOpen && !splitOpen && (
        <SessionDetailsPanel
          detail={detail}
          summary={summary}
          online={online}
          onClose={() => setDetailsOpen(false)}
        />
      )}

      {!isDesktop && (
        <SessionDetailsSheet
          open={detailsSheetOpen}
          detail={detail}
          summary={summary}
          online={online}
          onClose={() => setDetailsSheetOpen(false)}
        />
      )}

      {!isDesktop && (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          bridge={bridge}
          conn={conn}
          onOpenComputers={onOpenComputers}
          onNewSession={() => setNewOpen(true)}
          onEndSession={async () => {
            if (!state.activeId) return;
            await endSession(state.activeId);
            setDrawerOpen(false);
          }}
        />
      )}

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

      <SavedSessionsSheet
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        cwd={detail?.cwd}
        listSavedSessions={listSavedSessions}
        resumeSession={resumeSession}
        selectSession={selectSession}
        pinnedIds={state.prefs.pinned}
        onTogglePin={(key) => void togglePin(key, !state.prefs.pinned.includes(key))}
        archivedIds={state.prefs.archived}
      />

      <ChoiceSheet
        open={modelOpen}
        title="Model"
        subtitle="Change this session's model"
        items={modelItems}
        loading={modelsLoading}
        error={modelsError}
        searchable
        searchPlaceholder="Search by name or provider…"
        emptyText="No models available for this session."
        busyKey={pickBusy}
        onPick={(key) => void pickModel(key)}
        onClose={() => setModelOpen(false)}
      />

      <ChoiceSheet
        open={thinkingOpen}
        title="Reasoning"
        subtitle="Thinking level for this session"
        items={thinkingItems}
        error={thinkingError}
        emptyText="No levels available."
        busyKey={pickBusy}
        onPick={(key) => void pickThinking(key)}
        onClose={() => setThinkingOpen(false)}
      />

      <SessionToolsSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        onInbox={() => setInboxOpen(true)}
        onGit={() => setGitOpen(true)}
        onSplit={() => {
          if (splitOpen) exitSplit();
          else openSplitPicker();
        }}
        inboxCount={inboxCount}
        splitOpen={splitOpen}
      />

      <SplitViewSheet
        open={splitPickerOpen}
        sessions={sessions}
        activeId={state.activeId}
        selectedIds={splitOpen ? splitIds : state.activeId ? [state.activeId] : []}
        onApply={applySplit}
        onClose={() => setSplitPickerOpen(false)}
      />

      <GitChangesSheet
        open={gitOpen}
        session={summary}
        getGitDiff={getGitDiff}
        onClose={() => setGitOpen(false)}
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
    </div>
  );
}
