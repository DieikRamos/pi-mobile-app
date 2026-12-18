import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Inbox, Terminal, X } from "lucide-react";
import type { DialogResponse, SessionSummary } from "../types";
import { baseName } from "../lib/format";
import { sessionTitle } from "./SessionList";
import { DialogPrompt } from "./DialogPrompt";

export function pendingApprovalCount(sessions: SessionSummary[]): number {
  return sessions.filter((session) => session.status === "waiting" && Boolean(session.uiPrompt?.requestId)).length;
}

export function ApprovalInboxButton({
  count,
  onClick,
  className = "",
}: {
  count: number;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`icon-btn inbox-trigger ${className}`.trim()}
      onClick={onClick}
      aria-label={count > 0 ? `Approval inbox, ${count} pending` : "Approval inbox"}
      title={count > 0 ? `Approval inbox · ${count} pending` : "Approval inbox"}
    >
      <Inbox size={17} />
      {count > 0 && (
        <span className="inbox-badge" aria-hidden="true">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </button>
  );
}

function kindLabel(kind: string): string {
  switch (kind) {
    case "confirm":
      return "Approval request";
    case "select":
      return "Selection request";
    case "input":
      return "Input request";
    case "editor":
      return "Editor request";
    default:
      return "Request";
  }
}

export function ApprovalInbox({
  open,
  onClose,
  sessions,
  respondDialog,
  onOpenSession,
}: {
  open: boolean;
  onClose: () => void;
  sessions: SessionSummary[];
  respondDialog: (
    sessionId: string,
    requestId: string,
    response: DialogResponse,
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenSession?: (sessionId: string) => void;
}) {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setSelectedSessionId(null);
  }, [open]);

  useEffect(() => {
    if (!selectedSessionId) return;
    const session = sessions.find((item) => item.id === selectedSessionId);
    if (!session?.uiPrompt?.requestId) setSelectedSessionId(null);
  }, [sessions, selectedSessionId]);

  useEffect(() => {
    if (!open || selectedSessionId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selectedSessionId, onClose]);

  if (!open) return null;

  const actionable = sessions.filter((session) => session.status === "waiting" && session.uiPrompt?.requestId);
  const terminalWaiting = sessions.filter(
    (session) => session.status === "waiting" && session.uiPrompt && !session.uiPrompt.requestId,
  );
  const selectedSession = selectedSessionId
    ? sessions.find((session) => session.id === selectedSessionId) || null
    : null;
  const selectedPrompt = selectedSession?.uiPrompt?.requestId ? selectedSession.uiPrompt : null;

  return (
    <>
      <div className="sheet-root">
        <div className="scrim" onClick={onClose} />
        <section className="sheet inbox-sheet" role="dialog" aria-modal="true" aria-label="Approval inbox">
          <div className="sheet-handle" />
          <header className="sheet-head">
            <div>
              <h2>Approval inbox</h2>
              <p>All agent requests waiting across your sessions, in one place.</p>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={17} />
            </button>
          </header>

          <div className="sheet-body">
            {actionable.length === 0 && terminalWaiting.length === 0 ? (
              <div className="inbox-empty">
                <span className="inbox-empty-icon">
                  <CheckCircle2 size={20} />
                </span>
                <h3>No pending approvals</h3>
                <p>Agent requests from any session will show up here.</p>
              </div>
            ) : (
              <>
                {actionable.length > 0 && (
                  <div className="inbox-section">
                    <div className="inbox-section-head">
                      <span>Needs your approval</span>
                      <span className="count-chip">{actionable.length}</span>
                    </div>
                    <div className="inbox-list">
                      {actionable.map((session) => {
                        const prompt = session.uiPrompt!;
                        const title = sessionTitle(session);
                        return (
                          <button
                            key={session.id}
                            type="button"
                            className="inbox-item"
                            onClick={() => setSelectedSessionId(session.id)}
                            aria-label={`Review request from ${title}`}
                          >
                            <span className="inbox-item-icon">
                              <AlertTriangle size={15} />
                            </span>
                            <span className="inbox-item-body">
                              <span className="inbox-item-meta">
                                {baseName(session.cwd) || "Pi"} · {title} · {kindLabel(prompt.kind)}
                              </span>
                              <span className="inbox-item-title">{prompt.title || "Pi needs a decision"}</span>
                              {prompt.message && <span className="inbox-item-msg">{prompt.message}</span>}
                            </span>
                            <ChevronRight size={15} className="inbox-item-chev" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {terminalWaiting.length > 0 && (
                  <div className="inbox-section">
                    <div className="inbox-section-head">
                      <span>Waiting in the terminal</span>
                      <span className="count-chip">{terminalWaiting.length}</span>
                    </div>
                    <div className="inbox-list">
                      {terminalWaiting.map((session) => {
                        const prompt = session.uiPrompt!;
                        const title = sessionTitle(session);
                        return (
                          <div key={session.id} className="inbox-item inbox-item-passive">
                            <span className="inbox-item-icon terminal">
                              <Terminal size={15} />
                            </span>
                            <span className="inbox-item-body">
                              <span className="inbox-item-meta">
                                {baseName(session.cwd) || "Pi"} · {title}
                              </span>
                              <span className="inbox-item-title">Pi needs you in the terminal</span>
                              <span className="inbox-item-msg">
                                {kindLabel(prompt.kind)}
                                {prompt.title ? ` · ${prompt.title}` : ""}
                              </span>
                            </span>
                            {onOpenSession && (
                              <button
                                type="button"
                                className="ghost-btn inbox-open-btn"
                                onClick={() => {
                                  onClose();
                                  onOpenSession(session.id);
                                }}
                              >
                                Open
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {selectedSession && selectedPrompt?.requestId && (
        <DialogPrompt
          prompt={selectedPrompt as NonNullable<typeof selectedPrompt> & { requestId: string }}
          sessionName={sessionTitle(selectedSession)}
          cwd={selectedSession.cwd}
          onRespond={async (response) => {
            const requestId = selectedPrompt.requestId!;
            const result = await respondDialog(selectedSession.id, requestId, response);
            if (result.ok) setSelectedSessionId(null);
            return result;
          }}
        />
      )}
    </>
  );
}
