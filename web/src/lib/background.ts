import { registerPlugin } from "@capacitor/core";
import type { Connection } from "../types";

export type SessionNotification = {
  id: string;
  seq: number;
  sessionId: string;
  sessionName?: string;
  title: string;
  body: string;
  kind?: string;
  at?: number;
};

type PiBackgroundPlugin = {
  configure(options: { baseUrl: string; token: string }): Promise<void>;
  clear(): Promise<void>;
  getCursor(): Promise<{ seq?: number; hasCursor?: boolean }>;
  setCursor(options: { seq: number }): Promise<void>;
  openUrl(options: { url: string }): Promise<void>;
  notify(options: {
    title: string;
    body: string;
    id?: string;
    sessionId?: string;
    seq?: number;
  }): Promise<void>;
  notificationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
};

const PiBackground = registerPlugin<PiBackgroundPlugin>("PiBackground");
const ASKED_KEY = "pi-mobile.notifications.asked.v1";

export function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
}

function cursorKey(baseUrl: string): string {
  return `pi-mobile.notifications.v1:${baseUrl}`;
}

export function readLocalCursor(conn: Connection): number | null {
  try {
    const raw = localStorage.getItem(cursorKey(conn.baseUrl));
    if (raw === null || raw === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  } catch {
    return null;
  }
}

function writeLocalCursor(conn: Connection, seq: number) {
  try {
    localStorage.setItem(cursorKey(conn.baseUrl), String(seq));
  } catch {
    /* storage unavailable */
  }
}

export function clearLocalCursor(conn: Connection) {
  try {
    localStorage.removeItem(cursorKey(conn.baseUrl));
  } catch {
    /* storage unavailable */
  }
}

async function readNativeCursor(): Promise<number | null> {
  if (!isNativeShell()) return null;
  try {
    const result = await PiBackground.getCursor();
    if (result?.hasCursor && Number.isFinite(Number(result.seq))) return Math.floor(Number(result.seq));
  } catch {
    /* plugin unavailable (e.g. old APK or web test shell) */
  }
  return null;
}

export async function configureBackground(conn: Connection): Promise<void> {
  if (!isNativeShell()) return;
  try {
    await PiBackground.configure({ baseUrl: conn.baseUrl, token: conn.token });
  } catch {
    /* plugin unavailable */
  }
}

export async function clearBackground(): Promise<void> {
  if (!isNativeShell()) return;
  try {
    await PiBackground.clear();
  } catch {
    /* plugin unavailable */
  }
}

export async function setNotificationCursor(conn: Connection, seq: number): Promise<void> {
  const value = Number.isFinite(seq) && seq >= 0 ? Math.floor(seq) : 0;
  writeLocalCursor(conn, value);
  if (!isNativeShell()) return;
  try {
    await PiBackground.setCursor({ seq: value });
  } catch {
    /* plugin unavailable */
  }
}

/** Advance the shared cursor without ever moving it backwards. */
export async function advanceNotificationCursor(conn: Connection, seq: number): Promise<void> {
  const value = Number.isFinite(seq) && seq >= 0 ? Math.floor(seq) : 0;
  const local = readLocalCursor(conn);
  const native = await readNativeCursor();
  const current = Math.max(local ?? 0, native ?? 0);
  if (value <= current) return;
  await setNotificationCursor(conn, value);
}

/**
 * Decide where notification catch-up starts for a fresh WS connection.
 * Shares the cursor with the native background service so notifications
 * already shown while the app was in background are not repeated.
 */
export async function resolveStartCursor(conn: Connection, helloCursor: number): Promise<number | null> {
  const local = readLocalCursor(conn);
  const native = await readNativeCursor();
  let current = local;
  if (native !== null) current = current === null ? native : Math.max(current, native);

  if (current === null || helloCursor < current) {
    await setNotificationCursor(conn, helloCursor);
    return null;
  }
  if (helloCursor === current) return null;
  return current;
}

export async function requestNotificationPermissionOnce(): Promise<void> {
  try {
    if (localStorage.getItem(ASKED_KEY) === "1") return;
  } catch {
    /* ignore */
  }
  if (isNativeShell()) {
    try {
      localStorage.setItem(ASKED_KEY, "1");
    } catch {
      /* ignore */
    }
    try {
      await PiBackground.requestNotificationPermission();
    } catch {
      /* plugin unavailable */
    }
    return;
  }
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "default") return;
    localStorage.setItem(ASKED_KEY, "1");
    await Notification.requestPermission();
  } catch {
    /* browser without notification API or blocked */
  }
}

export async function openNativeUrl(url: string): Promise<boolean> {
  if (!isNativeShell()) return false;
  try {
    await PiBackground.openUrl({ url });
    return true;
  } catch {
    return false;
  }
}

export async function showSystemNotification(notification: SessionNotification): Promise<void> {
  const title = notification.title || "Pi Mobile";
  const body = notification.body || "";
  if (isNativeShell()) {
    try {
      await PiBackground.notify({
        title,
        body,
        id: notification.id,
        sessionId: notification.sessionId,
        seq: notification.seq,
      });
      return;
    } catch {
      /* fall through to web notification */
    }
  }
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(title, { body, tag: `pi-mobile-${notification.seq}` });
    }
  } catch {
    /* notification not available */
  }
}
