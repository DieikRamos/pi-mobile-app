import { useCallback, useState } from "react";
import type { Connection } from "./types";
import { useBridge } from "./lib/useBridge";
import { clearBackground, clearLocalCursor } from "./lib/background";
import { dismissAndroidPrompt, shouldShowAndroidPrompt } from "./lib/android";
import { AndroidInstallPrompt } from "./components/AndroidInstallPrompt";
import { Pairing } from "./components/Pairing";
import { SessionsScreen } from "./components/SessionsScreen";
import { ChatScreen } from "./components/ChatScreen";

const STORAGE_KEY = "pi-mobile.connection.v1";

function loadConnection(): Connection | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.baseUrl === "string" && typeof parsed?.token === "string" && parsed.token) {
      return { baseUrl: parsed.baseUrl, token: parsed.token };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function saveConnection(conn: Connection) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conn));
  } catch {
    /* ignore */
  }
}

function takeHashToken(): string | null {
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw) return null;
  try {
    const params = new URLSearchParams(raw);
    const token = params.get("pair") || params.get("token");
    if (token) return token;
  } catch {
    /* ignore */
  }
  return null;
}

function Connected({
  conn,
  onConnect,
  onUnpair,
}: {
  conn: Connection;
  onConnect: (conn: Connection) => void;
  onUnpair: () => void;
}) {
  const bridge = useBridge(conn);

  if (bridge.state.authFailed) {
    return (
      <Pairing
        initialHost={conn.baseUrl}
        initialToken={conn.token}
        error="The code was not accepted by pi. Check the code shown by /mobile."
        onConnect={onConnect}
      />
    );
  }

  if (!bridge.state.activeId) {
    return <SessionsScreen bridge={bridge} conn={conn} onUnpair={onUnpair} />;
  }

  return <ChatScreen bridge={bridge} conn={conn} onUnpair={onUnpair} />;
}

export default function App() {
  const [showAndroidPrompt, setShowAndroidPrompt] = useState(() => shouldShowAndroidPrompt());
  const [conn, setConn] = useState<Connection | null>(() => {
    const hashToken = takeHashToken();
    if (hashToken) {
      const next: Connection = { baseUrl: window.location.origin, token: hashToken };
      saveConnection(next);
      try {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } catch {
        /* ignore */
      }
      return next;
    }
    return loadConnection();
  });

  const handleConnect = useCallback((next: Connection) => {
    saveConnection(next);
    setConn(next);
  }, []);

  const handleUnpair = useCallback(() => {
    if (conn) clearLocalCursor(conn);
    void clearBackground();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setConn(null);
  }, [conn]);

  const closeAndroidPrompt = useCallback(() => {
    dismissAndroidPrompt();
    setShowAndroidPrompt(false);
  }, []);

  return (
    <>
      {!conn ? (
        <Pairing onConnect={handleConnect} />
      ) : (
        <Connected key={`${conn.baseUrl}|${conn.token}`} conn={conn} onConnect={handleConnect} onUnpair={handleUnpair} />
      )}
      {showAndroidPrompt && <AndroidInstallPrompt onDismiss={closeAndroidPrompt} />}
    </>
  );
}
