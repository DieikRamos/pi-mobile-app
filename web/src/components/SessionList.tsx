import { Cpu, FolderOpen } from "lucide-react";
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
  return (
    <button type="button" className={`session-card ${active ? "active" : ""}`} onClick={onSelect}>
      <div className="session-top">
        <span className={`status-dot status-${session.offline ? "offline" : session.status}`} />
        <span className="session-title">{title}</span>
        <span className="session-time">{relativeTime(session.updatedAt)}</span>
      </div>
      <div className="session-preview">{session.preview || "No messages yet"}</div>
      <div className="session-meta">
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
        {session.status === "running" && !session.offline && <span className="meta-badge running">working</span>}
        {session.status === "waiting" && !session.offline && <span className="meta-badge waiting">waiting for you</span>}
        {session.sleeping && <span className="meta-badge sleeping">sleeping</span>}
        {session.offline && <span className="meta-badge offline">offline</span>}
      </div>
    </button>
  );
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
  return (
    <div className="session-list">
      {sessions.map((session) => (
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
