import { useCallback, useEffect, useMemo, useState } from "react";
import type { Connection, ConnectionProfile } from "./types";
import { useBridge } from "./lib/useBridge";
import { clearBackground, clearLocalCursor } from "./lib/background";
import { dismissAndroidPrompt, shouldShowAndroidPrompt } from "./lib/android";
import { AndroidInstallPrompt } from "./components/AndroidInstallPrompt";
import { Pairing } from "./components/Pairing";
import { SessionsScreen } from "./components/SessionsScreen";
import { ChatScreen } from "./components/ChatScreen";
import { ComputersSheet } from "./components/ComputersSheet";

const LEGACY_STORAGE_KEY = "pi-mobile.connection.v1";
const PROFILES_KEY = "pi-mobile.connections.v1";
const ACTIVE_COMPUTER_KEY = "pi-mobile.active-computer.v1";

function parseConnection(raw: unknown): Connection | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as any;
  if (typeof value.baseUrl === "string" && typeof value.token === "string" && value.token) {
    return { baseUrl: value.baseUrl, token: value.token };
  }
  return null;
}

function loadProfiles(): ConnectionProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const seen = new Set<string>();
        const profiles: ConnectionProfile[] = [];
        for (const item of parsed) {
          const conn = parseConnection(item);
          if (!conn || seen.has(conn.baseUrl)) continue;
          seen.add(conn.baseUrl);
          const extra = item as any;
          profiles.push({
            ...conn,
            hostname: typeof extra.hostname === "string" ? extra.hostname : undefined,
            label: typeof extra.label === "string" ? extra.label : undefined,
            lastConnectedAt: typeof extra.lastConnectedAt === "number" ? extra.lastConnectedAt : undefined,
          });
        }
        return profiles;
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const legacy = parseConnection(JSON.parse(raw));
    return legacy ? [{ ...legacy, lastConnectedAt: Date.now() }] : [];
  } catch {
    return [];
  }
}

function saveProfiles(profiles: ConnectionProfile[]) {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    /* ignore */
  }
}

function loadActiveBaseUrl(): string | null {
  try {
    const raw = localStorage.getItem(ACTIVE_COMPUTER_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

function saveActiveBaseUrl(baseUrl: string | null) {
  try {
    if (baseUrl) localStorage.setItem(ACTIVE_COMPUTER_KEY, baseUrl);
    else localStorage.removeItem(ACTIVE_COMPUTER_KEY);
  } catch {
    /* ignore */
  }
}

function mirrorLegacy(profile: ConnectionProfile | null) {
  try {
    if (profile) localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify({ baseUrl: profile.baseUrl, token: profile.token }));
    else localStorage.removeItem(LEGACY_STORAGE_KEY);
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

function initAppState(): { profiles: ConnectionProfile[]; activeBaseUrl: string | null } {
  const profiles = loadProfiles();
  let activeBaseUrl = loadActiveBaseUrl();
  const hashToken = takeHashToken();
  if (hashToken) {
    const baseUrl = window.location.origin;
    const existing = profiles.find((profile) => profile.baseUrl === baseUrl);
    const next: ConnectionProfile = {
      ...(existing || {}),
      baseUrl,
      token: hashToken,
      lastConnectedAt: Date.now(),
    };
    const index = profiles.findIndex((profile) => profile.baseUrl === baseUrl);
    if (index >= 0) profiles[index] = next;
    else profiles.push(next);
    activeBaseUrl = baseUrl;
    try {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch {
      /* ignore */
    }
    saveProfiles(profiles);
    saveActiveBaseUrl(activeBaseUrl);
    mirrorLegacy(next);
  }
  if (!activeBaseUrl || !profiles.some((profile) => profile.baseUrl === activeBaseUrl)) {
    activeBaseUrl = profiles[0]?.baseUrl || null;
  }
  return { profiles, activeBaseUrl };
}

function Connected({
  conn,
  profiles,
  activeBaseUrl,
  onConnect,
  onSwitchComputer,
  onRemoveComputer,
  onAddComputer,
  onUpdateHostname,
}: {
  conn: Connection;
  profiles: ConnectionProfile[];
  activeBaseUrl: string;
  onConnect: (conn: Connection) => void;
  onSwitchComputer: (baseUrl: string) => void;
  onRemoveComputer: (baseUrl: string) => void;
  onAddComputer: () => void;
  onUpdateHostname: (conn: Connection, hostname: string) => void;
}) {
  const bridge = useBridge(conn);
  const [computersOpen, setComputersOpen] = useState(false);
  const currentHostname = bridge.sessions[0]?.hostname || bridge.hostname;

  useEffect(() => {
    if (currentHostname) onUpdateHostname(conn, currentHostname);
  }, [conn, currentHostname, onUpdateHostname]);

  const openComputers = useCallback(() => setComputersOpen(true), []);

  const computerSheet = (
    <ComputersSheet
      open={computersOpen}
      onClose={() => setComputersOpen(false)}
      profiles={profiles}
      activeBaseUrl={activeBaseUrl}
      activeHostname={currentHostname}
      online={bridge.state.phase === "online"}
      onSwitch={(baseUrl) => {
        setComputersOpen(false);
        onSwitchComputer(baseUrl);
      }}
      onAdd={() => {
        setComputersOpen(false);
        onAddComputer();
      }}
      onRemove={(baseUrl) => onRemoveComputer(baseUrl)}
    />
  );

  if (bridge.state.authFailed) {
    return (
      <>
        <Pairing
          initialHost={conn.baseUrl}
          initialToken={conn.token}
          error="The code was not accepted by pi. Check the code shown by /mobile."
          onConnect={onConnect}
        />
        {computerSheet}
      </>
    );
  }

  return (
    <>
      {!bridge.state.activeId ? (
        <SessionsScreen bridge={bridge} conn={conn} onOpenComputers={openComputers} />
      ) : (
        <ChatScreen bridge={bridge} conn={conn} onOpenComputers={openComputers} />
      )}
      {computerSheet}
    </>
  );
}

export default function App() {
  const [showAndroidPrompt, setShowAndroidPrompt] = useState(() => shouldShowAndroidPrompt());
  const [appState, setAppState] = useState(() => initAppState());
  const [addingComputer, setAddingComputer] = useState(false);
  const { profiles, activeBaseUrl } = appState;
  const conn = useMemo(
    () => profiles.find((profile) => profile.baseUrl === activeBaseUrl) || null,
    [profiles, activeBaseUrl],
  );

  const handleConnect = useCallback((next: Connection) => {
    setAppState((prev) => {
      const list = prev.profiles.slice();
      const idx = list.findIndex((profile) => profile.baseUrl === next.baseUrl);
      const existing = idx >= 0 ? list[idx] : null;
      const updated: ConnectionProfile = {
        ...(existing || {}),
        baseUrl: next.baseUrl,
        token: next.token,
        lastConnectedAt: Date.now(),
      };
      if (idx >= 0) list[idx] = updated;
      else list.push(updated);
      saveProfiles(list);
      saveActiveBaseUrl(next.baseUrl);
      mirrorLegacy(updated);
      return { profiles: list, activeBaseUrl: next.baseUrl };
    });
    setAddingComputer(false);
  }, []);

  const handleSwitchComputer = useCallback((baseUrl: string) => {
    setAppState((prev) => {
      if (prev.activeBaseUrl === baseUrl || !prev.profiles.some((profile) => profile.baseUrl === baseUrl)) return prev;
      const list = prev.profiles.map((profile) =>
        profile.baseUrl === baseUrl ? { ...profile, lastConnectedAt: Date.now() } : profile,
      );
      saveProfiles(list);
      saveActiveBaseUrl(baseUrl);
      mirrorLegacy(list.find((profile) => profile.baseUrl === baseUrl) || null);
      return { profiles: list, activeBaseUrl: baseUrl };
    });
  }, []);

  const handleRemoveComputer = useCallback((baseUrl: string) => {
    setAppState((prev) => {
      const removed = prev.profiles.find((profile) => profile.baseUrl === baseUrl);
      if (removed) clearLocalCursor(removed);
      const list = prev.profiles.filter((profile) => profile.baseUrl !== baseUrl);
      let nextActive = prev.activeBaseUrl;
      if (nextActive === baseUrl) nextActive = list[0]?.baseUrl || null;
      saveProfiles(list);
      saveActiveBaseUrl(nextActive);
      mirrorLegacy(list.find((profile) => profile.baseUrl === nextActive) || null);
      if (nextActive === baseUrl || !nextActive) void clearBackground();
      return { profiles: list, activeBaseUrl: nextActive };
    });
  }, []);

  const handleUpdateHostname = useCallback((target: Connection, hostname: string) => {
    if (!hostname) return;
    setAppState((prev) => {
      const idx = prev.profiles.findIndex((profile) => profile.baseUrl === target.baseUrl);
      if (idx < 0 || prev.profiles[idx].hostname === hostname) return prev;
      const list = prev.profiles.slice();
      list[idx] = { ...list[idx], hostname };
      saveProfiles(list);
      return { ...prev, profiles: list };
    });
  }, []);

  const closeAndroidPrompt = useCallback(() => {
    dismissAndroidPrompt();
    setShowAndroidPrompt(false);
  }, []);

  return (
    <>
      {addingComputer ? (
        <Pairing onConnect={handleConnect} onCancel={() => setAddingComputer(false)} />
      ) : !conn ? (
        <Pairing onConnect={handleConnect} />
      ) : (
        <Connected
          key={`${conn.baseUrl}|${conn.token}`}
          conn={conn}
          profiles={profiles}
          activeBaseUrl={activeBaseUrl || conn.baseUrl}
          onConnect={handleConnect}
          onSwitchComputer={handleSwitchComputer}
          onRemoveComputer={handleRemoveComputer}
          onAddComputer={() => setAddingComputer(true)}
          onUpdateHostname={handleUpdateHostname}
        />
      )}
      {showAndroidPrompt && <AndroidInstallPrompt onDismiss={closeAndroidPrompt} />}
    </>
  );
}
