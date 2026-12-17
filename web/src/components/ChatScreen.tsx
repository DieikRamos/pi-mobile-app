import { useEffect, useRef, useState } from "react";
import { ArrowDown, Loader2, PanelLeft } from "lucide-react";
import type { Connection } from "../types";
import type { useBridge } from "../lib/useBridge";
import { homeShorten, modelLabel } from "../lib/format";
import { Composer } from "./Composer";
import { DialogPrompt } from "./DialogPrompt";
import { Drawer } from "./Drawer";
import { MessageList } from "./MessageList";
import { NewSessionSheet } from "./NewSessionSheet";
import { sessionTitle } from "./SessionList";

export function ChatScreen({
  bridge,
  conn,
  onUnpair,
}: {
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onUnpair: () => void;
}) {
  const { state, sessions, detail, sendPrompt, abort, endSession, respondDialog, createSession, listProjects, selectSession } = bridge;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [nearBottom, setNearBottom] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);

  const summary = detail || sessions.find((session) => session.id === state.activeId) || null;
  const title = summary ? sessionTitle(summary) : "Sessão";
  const model = modelLabel(summary?.model);
  const cwd = homeShorten(summary?.cwd);
  const status = detail?.status || summary?.status || "idle";
  const online = state.phase === "online";
  const statusLabel = !online ? "reconectando" : status === "running" ? "trabalhando" : status === "waiting" ? "aguardando você" : "ocioso";
  const statusClass = !online ? "offline" : status;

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
  }, [state.activeId]);

  return (
    <div className="chat-shell">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => setDrawerOpen(true)} aria-label="Abrir sessões">
          <PanelLeft size={19} />
        </button>
        <div className="topbar-title">
          <div className="topbar-name">{title}</div>
          <div className="topbar-sub">{[model, cwd].filter(Boolean).join(" · ") || "pi"}</div>
        </div>
        <div className={`status-pill status-${statusClass}`} title={statusLabel}>
          <span className={`status-dot status-${statusClass}`} />
          <span>{statusLabel}</span>
        </div>
      </header>

      {!online && (
        <div className="conn-banner" role="status">
          <Loader2 size={13} className="spin" /> Reconectando ao pi…
        </div>
      )}

      <div className="messages" ref={scrollRef} onScroll={handleScroll}>
        <div className="messages-inner">
          {detail ? (
            <MessageList detail={detail} />
          ) : (
            <div className="session-loading">
              <Loader2 className="spin" size={22} />
              <span>Carregando sessão…</span>
            </div>
          )}
        </div>
      </div>

      {!nearBottom && (
        <button type="button" className="jump-btn" onClick={() => scrollToBottom(true)}>
          <ArrowDown size={15} /> Ir para o fim
        </button>
      )}

      <Composer status={status} onSend={sendPrompt} onAbort={abort} />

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
          onRespond={(response) => respondDialog(detail.uiPrompt!.requestId!, response)}
        />
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        bridge={bridge}
        conn={conn}
        onUnpair={onUnpair}
        onNewSession={() => setNewOpen(true)}
        onEndSession={async () => {
          if (!state.activeId) return;
          await endSession(state.activeId);
          setDrawerOpen(false);
        }}
      />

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
    </div>
  );
}
