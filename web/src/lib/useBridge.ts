import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type {
  CommandInfo,
  Connection,
  DialogResponse,
  FileSuggestion,
  GitDiffData,
  ProjectSuggestion,
  PromptFile,
  PromptImage,
  SavedSession,
  SessionDetail,
  SessionSummary,
  ToastItem,
  WorkspaceFolder,
  WorkspacePrefs,
} from "../types";
import { applyEvent } from "./events";
import {
  advanceNotificationCursor,
  configureBackground,
  requestNotificationPermissionOnce,
  resolveStartCursor,
  showSystemNotification,
  type SessionNotification,
} from "./background";

export type Phase = "connecting" | "online" | "offline";

type State = {
  phase: Phase;
  authFailed: boolean;
  hostname: string;
  prefs: WorkspacePrefs;
  sessions: SessionSummary[];
  activeId: string | null;
  detail: SessionDetail | null;
  watchedDetails: Record<string, SessionDetail>;
  loadingSession: boolean;
  endedNotice: string | null;
  toasts: ToastItem[];
};

type Action =
  | { type: "hello"; sessions: SessionSummary[]; hostname?: string; prefs?: WorkspacePrefs }
  | { type: "prefs"; prefs: WorkspacePrefs }
  | { type: "watched_session"; session: SessionDetail }
  | { type: "watch_set"; ids: string[] }
  | { type: "sessions"; sessions: SessionSummary[] }
  | { type: "session"; session: SessionDetail }
  | { type: "session_state"; sessionId: string; state: Partial<SessionSummary> }
  | { type: "session_removed"; sessionId: string }
  | { type: "session_missing"; sessionId: string | null }
  | { type: "select"; id: string }
  | { type: "clear_active" }
  | { type: "event"; sessionId: string; event: any }
  | { type: "dialog_answered"; sessionId?: string; requestId?: string }
  | { type: "offline" }
  | { type: "auth_failed" }
  | { type: "dismiss_notice" }
  | { type: "toast"; toast: ToastItem }
  | { type: "dismiss_toast"; id: string };

const initialState: State = {
  phase: "connecting",
  authFailed: false,
  hostname: "",
  prefs: { pinned: [], archived: [], hiddenProjects: [], folders: [], sessionFolders: {} },
  sessions: [],
  activeId: null,
  detail: null,
  watchedDetails: {},
  loadingSession: false,
  endedNotice: null,
  toasts: [],
};

type PendingRequest = { resolve: (msg: any) => void; timer: number };

function parsePrefs(raw: any): WorkspacePrefs {
  const list = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
      : [];
  const folders: WorkspaceFolder[] = [];
  if (Array.isArray(raw?.folders)) {
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    for (const item of raw.folders) {
      if (!item || typeof item !== "object") continue;
      const id = typeof item.id === "string" ? item.id.trim() : "";
      const name = typeof item.name === "string" ? item.name.trim() : "";
      if (!id || !name || seenIds.has(id) || seenNames.has(name.toLowerCase())) continue;
      seenIds.add(id);
      seenNames.add(name.toLowerCase());
      folders.push({ id, name });
      if (folders.length >= 50) break;
    }
  }
  const folderIds = new Set(folders.map((folder) => folder.id));
  const sessionFolders: Record<string, string> = {};
  if (raw?.sessionFolders && typeof raw.sessionFolders === "object" && !Array.isArray(raw.sessionFolders)) {
    let count = 0;
    for (const [key, folderId] of Object.entries(raw.sessionFolders)) {
      if (count >= 500) break;
      const trimmed = key.trim();
      if (!trimmed || typeof folderId !== "string" || !folderIds.has(folderId)) continue;
      sessionFolders[trimmed] = folderId;
      count += 1;
    }
  }
  return {
    pinned: list(raw?.pinned),
    archived: list(raw?.archived),
    hiddenProjects: list(raw?.hiddenProjects),
    folders,
    sessionFolders,
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "hello":
      return {
        ...state,
        phase: "online",
        authFailed: false,
        hostname: action.hostname || "",
        prefs: action.prefs || parsePrefs(null),
        watchedDetails: {},
        sessions: action.sessions,
        loadingSession: Boolean(state.activeId),
      };
    case "prefs":
      return { ...state, prefs: action.prefs };
    case "watch_set": {
      const ids = action.ids;
      const current = Object.keys(state.watchedDetails);
      if (current.length === ids.length && current.every((id) => ids.includes(id))) return state;
      const next: Record<string, SessionDetail> = {};
      for (const id of ids) {
        if (state.watchedDetails[id]) next[id] = state.watchedDetails[id];
      }
      return { ...state, watchedDetails: next };
    }
    case "watched_session": {
      const id = action.session.id;
      const prev = state.watchedDetails[id];
      const base = state.detail?.id === id ? state.detail : prev;
      return {
        ...state,
        watchedDetails: {
          ...state.watchedDetails,
          [id]: {
            ...action.session,
            toolRuns: {
              ...(base?.toolRuns || {}),
              ...(action.session.toolRuns || {}),
            },
          },
        },
      };
    }
    case "sessions":
      return { ...state, sessions: action.sessions };
    case "session":
      return {
        ...state,
        activeId: action.session.id,
        detail:
          state.detail && state.detail.id === action.session.id
            ? { ...action.session, toolRuns: state.detail.toolRuns }
            : { ...action.session, toolRuns: state.detail?.toolRuns || {} },
        loadingSession: false,
        endedNotice: null,
      };
    case "session_state": {
      const patch = action.state || {};
      const sessions = state.sessions.map((session) =>
        session.id === action.sessionId ? { ...session, ...patch } : session,
      );
      const exists = state.sessions.some((session) => session.id === action.sessionId);
      const nextSessions = exists
        ? sessions
        : [...state.sessions, { ...(patch as SessionSummary), id: action.sessionId }];
      let detail = state.detail;
      if (detail && detail.id === action.sessionId) {
        detail = { ...detail, ...patch };
      }
      let watchedDetails = state.watchedDetails;
      if (watchedDetails[action.sessionId]) {
        watchedDetails = {
          ...watchedDetails,
          [action.sessionId]: { ...watchedDetails[action.sessionId], ...patch },
        };
      }
      return { ...state, sessions: nextSessions, detail, watchedDetails };
    }
    case "session_removed": {
      const watchedDetails = { ...state.watchedDetails };
      delete watchedDetails[action.sessionId];
      if (state.activeId !== action.sessionId) {
        return {
          ...state,
          sessions: state.sessions.filter((s) => s.id !== action.sessionId),
          watchedDetails,
        };
      }
      return {
        ...state,
        sessions: state.sessions.filter((s) => s.id !== action.sessionId),
        watchedDetails,
        activeId: null,
        detail: null,
        loadingSession: false,
        endedNotice: "The session was ended on the computer.",
      };
    }
    case "session_missing":
      return {
        ...state,
        activeId: null,
        detail: null,
        loadingSession: false,
        endedNotice: "That session is no longer active.",
      };
    case "select":
      return {
        ...state,
        activeId: action.id,
        detail: state.detail && state.detail.id === action.id ? state.detail : null,
        loadingSession: true,
        endedNotice: null,
      };
    case "clear_active":
      return { ...state, activeId: null, detail: null, loadingSession: false, endedNotice: null };
    case "event": {
      let changed = false;
      let detail = state.detail;
      if (detail && detail.id === action.sessionId) {
        detail = applyEvent(detail, action.event);
        changed = true;
      }
      let watchedDetails = state.watchedDetails;
      const watched = watchedDetails[action.sessionId];
      if (watched) {
        watchedDetails = { ...watchedDetails, [action.sessionId]: applyEvent(watched, action.event) };
        changed = true;
      }
      if (!changed) return state;
      return { ...state, detail, watchedDetails };
    }
    case "dialog_answered": {
      const targetId = action.sessionId || state.detail?.id;
      if (!targetId) return state;
      const matches = (prompt: SessionSummary["uiPrompt"]) =>
        Boolean(prompt) && (!action.requestId || prompt?.requestId === action.requestId);
      let changed = false;
      const sessions = state.sessions.map((session) => {
        if (session.id !== targetId || !matches(session.uiPrompt)) return session;
        changed = true;
        return { ...session, uiPrompt: null };
      });
      const clearPrompt = <T extends SessionDetail>(detail: T | null): T | null => {
        if (!detail || detail.id !== targetId || !matches(detail.uiPrompt)) return detail;
        changed = true;
        return {
          ...detail,
          uiPrompt: null,
          status: detail.status === "waiting" ? ("running" as const) : detail.status,
        };
      };
      const detail = clearPrompt(state.detail);
      let watchedDetails = state.watchedDetails;
      if (watchedDetails[targetId]) {
        const nextWatched = clearPrompt(watchedDetails[targetId]);
        if (nextWatched) watchedDetails = { ...watchedDetails, [targetId]: nextWatched };
      }
      if (!changed) return state;
      return { ...state, sessions, detail, watchedDetails };
    }
    case "offline":
      return { ...state, phase: "offline" };
    case "auth_failed":
      return { ...state, phase: "offline", authFailed: true };
    case "dismiss_notice":
      return { ...state, endedNotice: null };
    case "toast": {
      const current = action.toast.sessionId
        ? state.toasts.filter((toast) => toast.sessionId !== action.toast.sessionId)
        : state.toasts;
      return { ...state, toasts: [...current.slice(-2), action.toast] };
    }
    case "dismiss_toast":
      return { ...state, toasts: state.toasts.filter((toast) => toast.id !== action.id) };
    default:
      return state;
  }
}

function wsUrl(conn: Connection): string {
  const base = conn.baseUrl.replace(/\/+$/, "");
  const url = new URL(base + "/ws");
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("token", conn.token);
  return url.toString();
}

export function activeSessionKey(conn: Connection): string {
  return `pi-mobile.active.v1:${conn.baseUrl}`;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `r_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function useBridge(conn: Connection) {
  const [state, dispatch] = useReducer(reducer, initialState, (base) => ({
    ...base,
    activeId: localStorage.getItem(activeSessionKey(conn)) || null,
  }));

  const wsRef = useRef<WebSocket | null>(null);
  const activeIdRef = useRef<string | null>(state.activeId);
  const pendingRef = useRef(new Map<string, PendingRequest>());
  const watchIdsRef = useRef<string[]>([]);
  const toastSeqRef = useRef(0);
  const toastTimersRef = useRef(new Set<number>());
  const seenNotificationSeqsRef = useRef(new Set<number>());
  const maxSeenNotificationSeqRef = useRef(0);
  const notificationEpochRef = useRef("");
  const notificationQueueRef = useRef<Promise<void>>(Promise.resolve());

  activeIdRef.current = state.activeId;

  const send = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const subscribe = useCallback(
    (id: string | null) => {
      if (id) send({ type: "subscribe", sessionId: id });
      else send({ type: "unsubscribe" });
    },
    [send],
  );

  useEffect(() => {
    void configureBackground(conn);
  }, [conn]);

  useEffect(() => {
    let closedByUs = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    let gotHello = false;
    let fastFailures = 0;
    let openedAt = 0;
    const timeouts = new Set<number>();

    const resolveAllPending = (error: string) => {
      for (const [, pending] of pendingRef.current) {
        window.clearTimeout(pending.timer);
        pending.resolve({ ok: false, error });
      }
      pendingRef.current.clear();
    };

    const pushToast = (message: string, type = "info", sessionId?: string) => {
      if (closedByUs) return;
      const toastId = `t${++toastSeqRef.current}`;
      dispatch({ type: "toast", toast: { id: toastId, message, type, sessionId } });
      const timer = window.setTimeout(() => {
        timeouts.delete(timer);
        dispatch({ type: "dismiss_toast", id: toastId });
      }, 5000);
      timeouts.add(timer);
    };

    const deliverNotification = async (notification: SessionNotification) => {
      if (!notification || typeof notification !== "object" || typeof notification.seq !== "number") return;
      if (closedByUs) return;
      const title = notification.title || "Session finished";
      const body = notification.body || "";
      const background = typeof document !== "undefined" && document.hidden;
      if (background) {
        // Hidden app: always send a system notification.
        await showSystemNotification(notification);
      } else if (notification.sessionId !== activeIdRef.current) {
        // Visible app: only notify for a session the user is not currently viewing.
        pushToast(
          body ? `${title} — ${body}` : title,
          notification.kind === "error" ? "error" : "info",
          notification.sessionId,
        );
      }
      if (!closedByUs) await advanceNotificationCursor(conn, notification.seq);
    };

    const queueNotification = (notification: SessionNotification) => {
      if (!notification || typeof notification !== "object" || typeof notification.seq !== "number") return;
      // The live event and the reconnect catch-up response can both carry the
      // same finish notification; deliver each sequence at most once.
      if (seenNotificationSeqsRef.current.has(notification.seq)) return;
      seenNotificationSeqsRef.current.add(notification.seq);
      maxSeenNotificationSeqRef.current = Math.max(maxSeenNotificationSeqRef.current, notification.seq);
      notificationQueueRef.current = notificationQueueRef.current
        .then(() => deliverNotification(notification))
        .catch(() => {
          /* keep the queue alive after a failed notification */
        });
    };

    const queueCursorAdvance = (seq: number) => {
      notificationQueueRef.current = notificationQueueRef.current
        .then(async () => {
          if (!closedByUs) await advanceNotificationCursor(conn, seq);
        })
        .catch(() => {
          /* ignore */
        });
    };

    const scheduleRetry = () => {
      if (closedByUs) return;
      const delays = [600, 1000, 1600, 2500, 4000];
      const delay = delays[Math.min(attempt, delays.length - 1)];
      attempt++;
      dispatch({ type: "offline" });
      retryTimer = window.setTimeout(connect, delay);
    };

    const connect = () => {
      if (closedByUs) return;
      dispatch({ type: "offline" });
      try {
        ws = new WebSocket(wsUrl(conn));
      } catch {
        scheduleRetry();
        return;
      }
      wsRef.current = ws;
      openedAt = Date.now();

      ws.onopen = () => {
        attempt = 0;
        fastFailures = 0;
        openedAt = Date.now();
      };

      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") return;
        let msg: any;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        switch (msg.type) {
          case "hello": {
            gotHello = true;
            fastFailures = 0;
            dispatch({
              type: "hello",
              sessions: msg.sessions || [],
              hostname: typeof msg.hostname === "string" ? msg.hostname : "",
              prefs: parsePrefs(msg.prefs),
            });
            if (activeIdRef.current) subscribe(activeIdRef.current);
            if (watchIdsRef.current.length > 0) {
              send({ type: "watch_sessions", sessionIds: watchIdsRef.current });
            }
            void requestNotificationPermissionOnce();
            const helloCursor = typeof msg.notificationCursor === "number" ? msg.notificationCursor : 0;
            const helloEpoch = typeof msg.notificationEpoch === "string" ? msg.notificationEpoch : "";
            if (
              (helloEpoch && helloEpoch !== notificationEpochRef.current) ||
              helloCursor < maxSeenNotificationSeqRef.current
            ) {
              seenNotificationSeqsRef.current.clear();
              maxSeenNotificationSeqRef.current = helloCursor;
            }
            notificationEpochRef.current = helloEpoch;
            const socket = ws;
            void resolveStartCursor(conn, helloCursor).then((after) => {
              if (closedByUs || !socket || socket.readyState !== WebSocket.OPEN || after === null) return;
              socket.send(JSON.stringify({ type: "notifications_since", id: makeId(), after }));
            });
            break;
          }
          case "notification":
            queueNotification(msg.notification);
            break;
          case "notifications": {
            const list: SessionNotification[] = Array.isArray(msg.notifications) ? msg.notifications : [];
            for (const item of list) queueNotification(item);
            const serverCursor = typeof msg.cursor === "number" ? msg.cursor : null;
            if (serverCursor !== null) {
              const maxDelivered = list.reduce(
                (max, item) => (typeof item?.seq === "number" && item.seq > max ? item.seq : max),
                0,
              );
              if (list.length === 0 || serverCursor > maxDelivered) {
                queueCursorAdvance(serverCursor);
              }
            }
            break;
          }
          case "sessions":
            dispatch({ type: "sessions", sessions: msg.sessions || [] });
            break;
          case "prefs_updated":
            dispatch({
              type: "prefs",
              prefs: parsePrefs(msg.prefs),
            });
            break;
          case "watched_session":
            if (msg.session?.id) dispatch({ type: "watched_session", session: msg.session });
            break;
          case "session":
            dispatch({ type: "session", session: msg.session });
            break;
          case "session_state":
            dispatch({ type: "session_state", sessionId: msg.sessionId, state: msg.state || {} });
            break;
          case "session_removed":
            dispatch({ type: "session_removed", sessionId: msg.sessionId });
            if (activeIdRef.current === msg.sessionId) {
              localStorage.removeItem(activeSessionKey(conn));
            }
            break;
          case "session_missing":
            dispatch({ type: "session_missing", sessionId: msg.sessionId });
            localStorage.removeItem(activeSessionKey(conn));
            break;
          case "event": {
            const event = msg.event;
            if (event?.type === "hub_notify" && typeof event.message === "string" && event.message.trim()) {
              pushToast(event.message, event.notifyType || "info");
            }
            dispatch({ type: "event", sessionId: msg.sessionId, event });
            break;
          }
          case "cmd_result":
          case "create_result":
          case "dialog_result":
          case "projects":
          case "sessions_list":
          case "files":
          case "git_diff_result":
          case "prefs_result": {
            const key = msg.id ?? msg.requestId;
            const pending = key ? pendingRef.current.get(key) : undefined;
            if (pending) {
              window.clearTimeout(pending.timer);
              pendingRef.current.delete(key);
              pending.resolve(msg);
            }
            break;
          }
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        resolveAllPending("Connection lost");
        if (closedByUs) return;
        if (!gotHello && Date.now() - openedAt < 1500) {
          fastFailures++;
          if (fastFailures >= 2) {
            dispatch({ type: "auth_failed" });
          }
        }
        scheduleRetry();
      };

      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          /* ignore */
        }
      };
    };

    connect();

    return () => {
      closedByUs = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      for (const timer of timeouts) window.clearTimeout(timer);
      timeouts.clear();
      for (const [, pending] of pendingRef.current) window.clearTimeout(pending.timer);
      pendingRef.current.clear();
      const socket = ws;
      wsRef.current = null;
      if (socket) {
        socket.onclose = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onopen = null;
        try {
          socket.close();
        } catch {
          /* ignore */
        }
      }
    };
  }, [conn, subscribe]);

  const request = useCallback(
    (build: (id: string) => Record<string, unknown>, timeoutMs = 15000, fixedId?: string): Promise<any> => {
      return new Promise((resolve) => {
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          resolve({ ok: false, error: "No connection to pi" });
          return;
        }
        const id = fixedId || makeId();
        const timer = window.setTimeout(() => {
          pendingRef.current.delete(id);
          resolve({ ok: false, error: "Request timed out" });
        }, timeoutMs);
        pendingRef.current.set(id, { resolve, timer });
        const ok = send(build(id));
        if (!ok) {
          window.clearTimeout(timer);
          pendingRef.current.delete(id);
          resolve({ ok: false, error: "No connection to pi" });
        }
      });
    },
    [send],
  );

  const command = useCallback(
    async (name: string, payload: Record<string, unknown> = {}) => {
      const timeout = name === "compact" ? 180000 : 15000;
      const msg = await request(
        (id) => ({
          type: "cmd",
          id,
          sessionId: activeIdRef.current,
          command: { name, ...payload },
        }),
        timeout,
      );
      return { ok: Boolean(msg.ok), error: msg.error as string | undefined, data: msg.data };
    },
    [request],
  );

  const selectSession = useCallback(
    (id: string) => {
      localStorage.setItem(activeSessionKey(conn), id);
      dispatch({ type: "select", id });
      subscribe(id);
    },
    [conn, subscribe],
  );

  const closeSession = useCallback(() => {
    localStorage.removeItem(activeSessionKey(conn));
    dispatch({ type: "clear_active" });
    subscribe(null);
  }, [conn, subscribe]);

  const sendPrompt = useCallback(
    async (text: string, images: PromptImage[] = [], files: PromptFile[] = []) => {
      const payload: Record<string, unknown> = { text };
      if (images.length > 0) payload.images = images;
      if (files.length > 0) payload.files = files;
      const result = await command("prompt", payload);
      if (result.ok && navigator.vibrate) navigator.vibrate(8);
      return result;
    },
    [command],
  );

  const abort = useCallback(async () => {
    if (navigator.vibrate) navigator.vibrate(12);
    return command("abort");
  }, [command]);

  const createSession = useCallback(
    async (cwd: string, name?: string): Promise<{ ok: boolean; sessionId?: string; error?: string }> => {
      const msg = await request(
        (id) => ({ type: "create_session", id, cwd, name: name || undefined }),
        45000,
      );
      return { ok: Boolean(msg.ok), sessionId: msg.sessionId, error: msg.error };
    },
    [request],
  );

  const listProjects = useCallback(async (): Promise<{ ok: boolean; projects: ProjectSuggestion[] }> => {
    const msg = await request((id) => ({ type: "list_projects", id }), 6000);
    if (Array.isArray(msg.projects)) return { ok: true, projects: msg.projects };
    return { ok: false, projects: [] };
  }, [request]);

  const respondDialog = useCallback(
    async (
      sessionId: string,
      requestId: string,
      response: DialogResponse,
    ): Promise<{ ok: boolean; error?: string }> => {
      dispatch({ type: "dialog_answered", sessionId, requestId });
      const msg = await request(
        (id) => ({
          type: "dialog_response",
          id,
          sessionId,
          requestId: id,
          response,
        }),
        12000,
        requestId,
      );
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const endSession = useCallback(
    async (sessionId: string): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "close_session", id, sessionId }), 10000);
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const listCommands = useCallback(async (): Promise<{ ok: boolean; commands: CommandInfo[]; error?: string }> => {
    const msg = await command("list_commands");
    const commands = Array.isArray(msg.data?.commands) ? (msg.data.commands as CommandInfo[]) : [];
    return { ok: Boolean(msg.ok), commands, error: msg.error };
  }, [command]);

  const listModels = useCallback(
    async (): Promise<{
      ok: boolean;
      models: Array<{ provider: string; id: string; name: string; reasoning?: boolean }>;
      error?: string;
    }> => {
      const msg = await command("list_models");
      const models = Array.isArray(msg.data?.models) ? msg.data.models : [];
      return { ok: Boolean(msg.ok), models, error: msg.error };
    },
    [command],
  );

  const setModel = useCallback(
    async (model: { provider: string; id: string; name?: string }): Promise<{ ok: boolean; error?: string }> =>
      command("set_model", { provider: model.provider, id: model.id, modelName: model.name }),
    [command],
  );

  const setThinkingLevel = useCallback(
    async (level: string): Promise<{ ok: boolean; error?: string }> => command("set_thinking_level", { level }),
    [command],
  );

  const setSessionName = useCallback(
    async (name: string): Promise<{ ok: boolean; error?: string }> => command("set_name", { sessionName: name }),
    [command],
  );

  const compact = useCallback(
    async (instructions?: string): Promise<{ ok: boolean; error?: string }> =>
      command("compact", instructions ? { instructions } : {}),
    [command],
  );

  const listFiles = useCallback(
    async (query: string): Promise<FileSuggestion[]> => {
      const msg = await request(
        (id) => ({ type: "list_files", id, sessionId: activeIdRef.current, query }),
        5000,
      );
      return Array.isArray(msg.files) ? (msg.files as FileSuggestion[]) : [];
    },
    [request],
  );

  const listSavedSessions = useCallback(
    async (cwd?: string): Promise<{ ok: boolean; sessions: SavedSession[]; error?: string }> => {
      const msg = await request((id) => ({ type: "list_sessions", id, cwd: cwd || undefined }), 10000);
      if (Array.isArray(msg.sessions)) return { ok: true, sessions: msg.sessions as SavedSession[] };
      return { ok: false, sessions: [], error: msg.error };
    },
    [request],
  );

  const resumeSession = useCallback(
    async (sessionPath: string): Promise<{ ok: boolean; sessionId?: string; error?: string }> => {
      const msg = await request((id) => ({ type: "resume_session", id, sessionPath }), 45000);
      return { ok: Boolean(msg.ok), sessionId: msg.sessionId, error: msg.error };
    },
    [request],
  );

  const togglePin = useCallback(
    async (key: string, pinned: boolean): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "set_pinned", id, key, pinned }), 8000);
      if (msg.ok && msg.prefs) {
        dispatch({ type: "prefs", prefs: parsePrefs(msg.prefs) });
      }
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const toggleArchive = useCallback(
    async (key: string, archived: boolean): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "set_archived", id, key, archived }), 8000);
      if (msg.ok && msg.prefs) {
        dispatch({ type: "prefs", prefs: parsePrefs(msg.prefs) });
      }
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const setProjectHidden = useCallback(
    async (path: string, hidden: boolean): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "set_project_hidden", id, path, hidden }), 8000);
      if (msg.ok && msg.prefs) {
        dispatch({ type: "prefs", prefs: parsePrefs(msg.prefs) });
      }
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const saveFolders = useCallback(
    async (folders: WorkspaceFolder[]): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "set_folders", id, folders }), 8000);
      if (msg.ok && msg.prefs) {
        dispatch({ type: "prefs", prefs: parsePrefs(msg.prefs) });
      }
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const moveSessionToFolder = useCallback(
    async (key: string, folderId: string | null): Promise<{ ok: boolean; error?: string }> => {
      const msg = await request((id) => ({ type: "set_session_folder", id, key, folderId }), 8000);
      if (msg.ok && msg.prefs) {
        dispatch({ type: "prefs", prefs: parsePrefs(msg.prefs) });
      }
      return { ok: Boolean(msg.ok), error: msg.error };
    },
    [request],
  );

  const getGitDiff = useCallback(
    async (sessionId: string): Promise<{ ok: boolean; data?: GitDiffData; error?: string }> => {
      const msg = await request((id) => ({ type: "git_diff", id, sessionId }), 20000);
      return { ok: Boolean(msg.ok), data: msg.git, error: msg.error };
    },
    [request],
  );

  const watchSessions = useCallback(
    (sessionIds: string[]) => {
      const ids = [...new Set(sessionIds.filter((id) => typeof id === "string" && id.trim()))].slice(0, 6);
      watchIdsRef.current = ids;
      dispatch({ type: "watch_set", ids });
      send({ type: "watch_sessions", sessionIds: ids });
    },
    [send],
  );

  const dismissNotice = useCallback(() => dispatch({ type: "dismiss_notice" }), []);

  return useMemo(
    () => ({
      state,
      sessions: state.sessions,
      detail: state.detail,
      watchedDetails: state.watchedDetails,
      hostname: state.hostname,
      prefs: state.prefs,
      selectSession,
      closeSession,
      sendPrompt,
      abort,
      dismissNotice,
      createSession,
      listProjects,
      respondDialog,
      endSession,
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
      toggleArchive,
      setProjectHidden,
      saveFolders,
      moveSessionToFolder,
      getGitDiff,
      watchSessions,
    }),
    [
      state,
      selectSession,
      closeSession,
      sendPrompt,
      abort,
      dismissNotice,
      createSession,
      listProjects,
      respondDialog,
      endSession,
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
      toggleArchive,
      setProjectHidden,
      saveFolders,
      moveSessionToFolder,
      getGitDiff,
      watchSessions,
    ],
  );
}
