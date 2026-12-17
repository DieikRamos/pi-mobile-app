import { Cpu, FolderOpen, Monitor, Terminal } from "lucide-react";
import type { SessionSummary } from "../types";
import { baseName, modelLabel, relativeTime } from "../lib/format";

export function sessionTitle(session: { name?: string; cwd?: string }): string {
  if (session.name && session.name.trim()) return session.name.trim();
  const base = baseName(session.cwd);
  if (base) return base;
  return "Pi session";
}

export function SessionCard({
  session,
  active,
  onSelect,
}: {
  session: SessionSummary;
  active?: boolean;
  onSelect: () => void;
}) {
  const title = sessionTitle(session);
  const model = modelLabel(session.model);
  const folder = baseName(session.cwd);
  const offline = Boolean(session.offline);
  const stateClass = offline ? "offline" : session.sleeping ? "sleeping" : session.status;
  const stateLabel = offline
    ? "offline"
    : session.sleeping
      ? "sleeping"
      : session.status === "waiting"
        ? "waiting for you"
        : session.status === "running"
          ? "running"
          : "ready";

  return (
    <button
      type="button"
      className={`session-card ${active ? "active" : ""}`}
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
    >
      <span className={`status-dot status-${stateClass}`} aria-hidden="true" />
      <span className="session-main">
        <span className="session-top">
          <span className="session-title">{title}</span>
          <span className="session-time">{relativeTime(session.updatedAt)}</span>
        </span>
        <span className="session-preview">{session.preview || "No messages yet"}</span>
        <span className="session-meta">
          {session.status === "waiting" && !offline && (
            <span className="meta-badge waiting" title={stateLabel}>
              waiting for you
            </span>
          )}
          {session.status === "running" && !offline && !session.sleeping && (
            <span className="meta-badge running" title={stateLabel}>
              running
            </span>
          )}
          {session.sleeping && <span className="meta-badge sleeping">sleeping</span>}
          {offline && <span className="meta-badge offline">offline</span>}
          {folder && (
            <span className="meta-item">
              <FolderOpen size={11} />
              {folder}
            </span>
          )}
          {model && (
            <span className="meta-item">
              <Cpu size={11} />
              {model}
            </span>
          )}
          <span className="meta-item session-kind" title={session.managed ? "Hub-managed session" : "Terminal session"}>
            {session.managed ? <Monitor size={11} /> : <Terminal size={11} />}
            {session.managed ? "Hub" : "Terminal"}
          </span>
        </span>
      </span>
    </button>
  );
}

function priority(session: SessionSummary): number {
  if (session.status === "waiting" && !session.offline) return 0;
  if (session.status === "running" && !session.offline) return 1;
  if (session.sleeping) return 3;
  if (session.offline) return 4;
  return 2;
}

export function SessionList({
  sessions,
  activeId,
  onSelect,
}: {
  sessions: SessionSummary[];
  activeId?: string | null;
  onSelect: (id: string) => void;
}) {
  if (sessions.length === 0) return null;
  const ordered = sessions.slice().sort((a, b) => {
    const diff = priority(a) - priority(b);
    if (diff !== 0) return diff;
    return b.updatedAt - a.updatedAt;
  });
  return (
    <div className="session-list">
      {ordered.map((session) => (
        <SessionCard
          key={session.id}
          session={session}
          active={session.id === activeId}
          onSelect={() => onSelect(session.id)}
        />
      ))}
    </div>
  );
}
