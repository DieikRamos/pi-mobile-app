import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import type { Connection, SessionDetail, SessionSummary } from "../types";
import { applyEvent } from "./events";

export type Phase = "connecting" | "online" | "offline";

type State = {
  phase: Phase;
  authFailed: boolean;
  sessions: SessionSummary[];
  activeId: string | null;
  detail: SessionDetail | null;
  loadingSession: boolean;
  endedNotice: string | null;
};

type Action =
  | { type: "hello"; sessions: SessionSummary[] }
  | { type: "sessions"; sessions: SessionSummary[] }
  | { type: "session"; session: SessionDetail }
  | { type: "session_state"; sessionId: string; state: Partial<SessionSummary> }
  | { type: "session_removed"; sessionId: string }
  | { type: "session_missing"; sessionId: string | null }
  | { type: "select"; id: string }
  | { type: "clear_active" }
  | { type: "event"; sessionId: string; event: any }
  | { type: "offline" }
  | { type: "auth_failed" }
  | { type: "dismiss_notice" };

const initialState: State = {
  phase: "connecting",
  authFailed: false,
  sessions: [],
  activeId: null,
  detail: null,
  loadingSession: false,
  endedNotice: null,
};

function summarize(detail: SessionDetail): SessionSummary {
  const { messages, toolRuns, ...summary } = detail;
  return summary;
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "hello":
      return {
        ...state,
        phase: "online",
        authFailed: false,
        sessions: action.sessions,
        loadingSession: Boolean(state.activeId),
      };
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
      return { ...state, sessions: nextSessions, detail };
    }
    case "session_removed":
      if (state.activeId !== action.sessionId) {
        return { ...state, sessions: state.sessions.filter((s) => s.id !== action.sessionId) };
      }
      return {
        ...state,
        sessions: state.sessions.filter((s) => s.id !== action.sessionId),
        activeId: null,
        detail: null,
        loadingSession: false,
        endedNotice: "A sessão foi encerrada no computador.",
      };
    case "session_missing":
      return {
        ...state,
        activeId: null,
        detail: null,
        loadingSession: false,
        endedNotice: "Essa sessão não está mais ativa.",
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
    case "event":
      if (!state.detail || state.detail.id !== action.sessionId) return state;
      return { ...state, detail: applyEvent(state.detail, action.event) };
    case "offline":
      return { ...state, phase: "offline" };
    case "auth_failed":
      return { ...state, phase: "offline", authFailed: true };
    case "dismiss_notice":
      return { ...state, endedNotice: null };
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

export function useBridge(conn: Connection) {
  const [state, dispatch] = useReducer(reducer, initialState, (base) => ({
    ...base,
    activeId: localStorage.getItem(activeSessionKey(conn)) || null,
  }));

  const wsRef = useRef<WebSocket | null>(null);
  const activeIdRef = useRef<string | null>(state.activeId);
  const detailRef = useRef<SessionDetail | null>(state.detail);
  const pendingRef = useRef(
    new Map<string, { resolve: (value: { ok: boolean; error?: string }) => void; timer: number }>(),
  );

  activeIdRef.current = state.activeId;
  detailRef.current = state.detail;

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
    let closedByUs = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    let gotHello = false;
    let fastFailures = 0;
    let openedAt = 0;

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
            dispatch({ type: "hello", sessions: msg.sessions || [] });
            if (activeIdRef.current) subscribe(activeIdRef.current);
            break;
          }
          case "sessions":
            dispatch({ type: "sessions", sessions: msg.sessions || [] });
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
          case "event":
            dispatch({ type: "event", sessionId: msg.sessionId, event: msg.event });
            break;
          case "cmd_result": {
            const pending = pendingRef.current.get(msg.id);
            if (pending) {
              window.clearTimeout(pending.timer);
              pendingRef.current.delete(msg.id);
              pending.resolve({ ok: Boolean(msg.ok), error: msg.error });
            }
            break;
          }
          default:
            break;
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        for (const [id, pending] of pendingRef.current) {
          window.clearTimeout(pending.timer);
          pending.resolve({ ok: false, error: "Conexão perdida" });
          pendingRef.current.delete(id);
        }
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

    const scheduleRetry = () => {
      if (closedByUs) return;
      const delays = [600, 1000, 1600, 2500, 4000];
      const delay = delays[Math.min(attempt, delays.length - 1)];
      attempt++;
      dispatch({ type: "offline" });
      retryTimer = window.setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByUs = true;
      if (retryTimer) window.clearTimeout(retryTimer);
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

  const command = useCallback(
    (name: string, payload: Record<string, unknown> = {}): Promise<{ ok: boolean; error?: string }> => {
      return new Promise((resolve) => {
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) {
          resolve({ ok: false, error: "Sem conexão com o pi" });
          return;
        }
        const id =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `c_${Date.now()}_${Math.random().toString(16).slice(2)}`;
        const timer = window.setTimeout(() => {
          pendingRef.current.delete(id);
          resolve({ ok: false, error: "Tempo esgotado" });
        }, 15000);
        pendingRef.current.set(id, { resolve, timer });
        const ok = send({
          type: "cmd",
          id,
          sessionId: activeIdRef.current,
          command: { name, ...payload },
        });
        if (!ok) {
          window.clearTimeout(timer);
          pendingRef.current.delete(id);
          resolve({ ok: false, error: "Sem conexão com o pi" });
        }
      });
    },
    [send],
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
    async (text: string) => {
      const result = await command("prompt", { text });
      if (result.ok && navigator.vibrate) navigator.vibrate(8);
      return result;
    },
    [command],
  );

  const abort = useCallback(async () => {
    if (navigator.vibrate) navigator.vibrate(12);
    return command("abort");
  }, [command]);

  const dismissNotice = useCallback(() => dispatch({ type: "dismiss_notice" }), []);

  return useMemo(
    () => ({
      state,
      sessions: state.sessions,
      detail: state.detail,
      selectSession,
      closeSession,
      sendPrompt,
      abort,
      dismissNotice,
    }),
    [state, selectSession, closeSession, sendPrompt, abort, dismissNotice],
  );
}
