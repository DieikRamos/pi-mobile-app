import {
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Cpu,
  FolderOpen,
  Loader2,
  Monitor,
  Moon,
  Terminal,
  WifiOff,
} from "lucide-react";
import type { SessionSummary } from "../types";
import { baseName, modelLabel, relativeTime } from "../lib/format";

export function sessionTitle(session: { name?: string; cwd?: string }): string {
  if (session.name && session.name.trim()) return session.name.trim();
  const base = baseName(session.cwd);
  if (base) return base;
  return "Pi session";
}

function stateOf(session: SessionSummary) {
  if (session.offline) return "offline";
  if (session.sleeping) return "sleeping";
  if (session.status === "waiting") return "waiting";
  if (session.status === "running") return "running";
  return "ready";
}

function StatusIcon({ state }: { state: ReturnType<typeof stateOf> }) {
  const props = { size: 16, strokeWidth: 1.9 };
  switch (state) {
    case "waiting":
      return <CircleAlert {...props} />;
    case "running":
      return <Loader2 {...props} className="spin" />;
    case "sleeping":
      return <Moon {...props} />;
    case "offline":
      return <WifiOff {...props} />;
    default:
      return <CheckCircle2 {...props} />;
  }
}

export function SessionCard({
  session,
  active,
  onSelect,
  grouped = false,
}: {
  session: SessionSummary;
  active?: boolean;
  onSelect: () => void;
  grouped?: boolean;
}) {
  const title = sessionTitle(session);
  const model = modelLabel(session.model);
  const folder = baseName(session.cwd);
  const state = stateOf(session);
  const stateLabel =
    state === "waiting"
      ? "waiting for you"
      : state === "running"
        ? "running"
        : state === "sleeping"
          ? "sleeping"
          : state === "offline"
            ? "offline"
            : "ready";

  return (
    <button
      type="button"
      className={`session-card ${active ? "active" : ""} session-state-${state}`}
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
    >
      <span className={`session-status-icon state-${state}`} title={stateLabel}>
        <StatusIcon state={state} />
        <span className="sr-only">{stateLabel}</span>
      </span>
      <span className="session-main">
        <span className="session-top">
          <span className="session-title">{title}</span>
          <span className="session-time">{relativeTime(session.updatedAt)}</span>
        </span>
        <span className="session-preview">{session.preview || "No messages yet"}</span>
        <span className="session-meta">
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
          <span
            className="meta-item session-kind"
            title={session.managed ? "Hub-managed session" : "Terminal session"}
          >
            {session.managed ? <Monitor size={11} /> : <Terminal size={11} />}
            {session.managed ? "Hub" : "Terminal"}
          </span>
          {state === "waiting" && (
            <span className={`meta-badge waiting ${grouped ? "sr-only" : ""}`.trim()} title={stateLabel}>
              waiting for you
            </span>
          )}
          {state === "running" && (
            <span className={`meta-badge running ${grouped ? "sr-only" : ""}`.trim()} title={stateLabel}>
              running
            </span>
          )}
          {state === "sleeping" && (
            <span className={`meta-badge sleeping ${grouped ? "sr-only" : ""}`.trim()}>sleeping</span>
          )}
          {state === "offline" && (
            <span className={`meta-badge offline ${grouped ? "sr-only" : ""}`.trim()}>offline</span>
          )}
        </span>
      </span>
      <ChevronRight size={15} className="session-chev" aria-hidden="true" />
    </button>
  );
}

function priority(session: SessionSummary): number {
  if (session.offline) return 4;
  if (session.sleeping) return 3;
  if (session.status === "waiting") return 0;
  if (session.status === "running") return 1;
  return 2;
}

export function SessionList({
  sessions,
  activeId,
  onSelect,
  grouped = false,
}: {
  sessions: SessionSummary[];
  activeId?: string | null;
  onSelect: (id: string) => void;
  grouped?: boolean;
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
          grouped={grouped}
        />
      ))}
    </div>
  );
}
