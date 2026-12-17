import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, Loader2, PanelLeft } from "lucide-react";
import type { CommandInfo, Connection, PromptImage } from "../types";
import type { useBridge } from "../lib/useBridge";
import { BUILTIN_COMMANDS, THINKING_DESCRIPTIONS, THINKING_LEVELS, mergeCommands } from "../lib/commands";
import { homeShorten, modelLabel } from "../lib/format";
import { ChoiceSheet } from "./ChoiceSheet";
import { Composer } from "./Composer";
import { DialogPrompt } from "./DialogPrompt";
import { Drawer } from "./Drawer";
import { MessageList } from "./MessageList";
import { NewSessionSheet } from "./NewSessionSheet";
import { SavedSessionsSheet } from "./SavedSessions";
import { sessionTitle } from "./SessionList";

type ModelOption = { provider: string; id: string; name: string; reasoning?: boolean };

// Slash commands handled by the app itself; they never carry image attachments.
const APP_COMMANDS = new Set(["resume", "new", "model", "thinking", "compact", "name", "abort", "stop"]);

export function ChatScreen({
  bridge,
  conn,
  onUnpair,
}: {
  bridge: ReturnType<typeof useBridge>;
  conn: Connection;
  onUnpair: () => void;
}) {
  const {
    state,
    sessions,
    detail,
    sendPrompt,
    abort,
    endSession,
    respondDialog,
    createSession,
    listProjects,
    selectSession,
    listCommands,
    listModels,
    setModel,
    setThinkingLevel,
    setSessionName,
    compact,
    listFiles,
    listSavedSessions,
    resumeSession,
  } = bridge;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [commands, setCommands] = useState<CommandInfo[]>(BUILTIN_COMMANDS);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [thinkingError, setThinkingError] = useState<string | null>(null);
  const [pickBusy, setPickBusy] = useState<string | null>(null);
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

  // Command catalog for the current session (pi commands + built-in app shortcuts).
  useEffect(() => {
    if (!detail?.id) {
      setCommands(BUILTIN_COMMANDS);
      return;
    }
    let cancelled = false;
    void listCommands().then((result) => {
      if (cancelled) return;
      const fetched = result.ok ? result.commands : [];
      setCommands(mergeCommands(BUILTIN_COMMANDS, fetched));
    });
    return () => {
      cancelled = true;
    };
  }, [detail?.id, listCommands]);

  // Model list is loaded when the picker opens.
  useEffect(() => {
    if (!modelOpen) return;
    let cancelled = false;
    setModelsLoading(true);
    setModelsError(null);
    void listModels().then((result) => {
      if (cancelled) return;
      setModelsLoading(false);
      if (result.ok) setModels(result.models);
      else setModelsError(result.error || "Não foi possível listar os modelos.");
    });
    return () => {
      cancelled = true;
    };
  }, [modelOpen, listModels]);

  const pickModel = async (key: string) => {
    const selected = models.find((item) => `${item.provider}/${item.id}` === key);
    if (!selected) return;
    setPickBusy(key);
    setModelsError(null);
    const result = await setModel(selected);
    setPickBusy(null);
    if (result.ok) setModelOpen(false);
    else setModelsError(result.error || "Não foi possível trocar o modelo.");
  };

  const pickThinking = async (level: string) => {
    setPickBusy(level);
    setThinkingError(null);
    const result = await setThinkingLevel(level);
    setPickBusy(null);
    if (result.ok) setThinkingOpen(false);
    else setThinkingError(result.error || "Não foi possível ajustar o raciocínio.");
  };

  // Slash commands that the app handles itself; everything else goes to pi.
  const handleSend = useCallback(
    async (text: string, images: PromptImage[] = []): Promise<{ ok: boolean; error?: string }> => {
      const match = /^\/([a-zA-Z0-9_:-]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
      if (!match) return sendPrompt(text, images);
      const name = match[1].toLowerCase();
      const args = (match[2] || "").trim();
      if (images.length > 0) {
        if (APP_COMMANDS.has(name)) {
          return { ok: false, error: "Remova as imagens para usar este comando" };
        }
        return sendPrompt(text, images);
      }
      switch (name) {
        case "resume":
          setSavedOpen(true);
          return { ok: true };
        case "new": {
          const folder = detail?.cwd || summary?.cwd;
          if (!folder) return { ok: false, error: "Sessão sem pasta de trabalho definida" };
          const result = await createSession(folder, args || undefined);
          if (!result.ok || !result.sessionId) {
            return { ok: false, error: result.error || "Não foi possível iniciar a sessão" };
          }
          selectSession(result.sessionId);
          return { ok: true };
        }
        case "model":
          setModelsError(null);
          setModelOpen(true);
          return { ok: true };
        case "thinking": {
          if (!args) {
            setThinkingError(null);
            setThinkingOpen(true);
            return { ok: true };
          }
          const level = args.toLowerCase();
          if (!(THINKING_LEVELS as readonly string[]).includes(level)) {
            return { ok: false, error: `Nível inválido. Use: ${THINKING_LEVELS.join(", ")}` };
          }
          return setThinkingLevel(level);
        }
        case "compact":
          return compact(args || undefined);
        case "name": {
          if (!args) return { ok: false, error: "Use /name <nome>" };
          return setSessionName(args);
        }
        case "abort":
        case "stop": {
          await abort();
          return { ok: true };
        }
        default:
          return sendPrompt(text);
      }
    },
    [abort, compact, createSession, detail?.cwd, selectSession, sendPrompt, setSessionName, setThinkingLevel, summary?.cwd],
  );

  const modelItems = models.map((item) => ({
    key: `${item.provider}/${item.id}`,
    label: item.name,
    sub: `${item.provider} · ${item.id}${item.reasoning ? " · reasoning" : ""}`,
    selected: Boolean(detail?.model && detail.model.provider === item.provider && detail.model.id === item.id),
  }));

  const thinkingItems = THINKING_LEVELS.map((level) => ({
    key: level,
    label: level,
    sub: THINKING_DESCRIPTIONS[level],
    selected: (detail?.thinkingLevel || "").toLowerCase() === level,
  }));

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

      <Composer status={status} onSend={handleSend} onAbort={abort} commands={commands} onFiles={listFiles} />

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

      <SavedSessionsSheet
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        cwd={detail?.cwd}
        listSavedSessions={listSavedSessions}
        resumeSession={resumeSession}
        selectSession={selectSession}
      />

      <ChoiceSheet
        open={modelOpen}
        title="Modelo"
        subtitle="Trocar o modelo desta sessão"
        items={modelItems}
        loading={modelsLoading}
        error={modelsError}
        searchable
        searchPlaceholder="Buscar por nome ou provider…"
        emptyText="Nenhum modelo disponível para esta sessão."
        busyKey={pickBusy}
        onPick={(key) => void pickModel(key)}
        onClose={() => setModelOpen(false)}
      />

      <ChoiceSheet
        open={thinkingOpen}
        title="Raciocínio"
        subtitle="Nível de thinking desta sessão"
        items={thinkingItems}
        error={thinkingError}
        emptyText="Nenhum nível disponível."
        busyKey={pickBusy}
        onPick={(key) => void pickThinking(key)}
        onClose={() => setThinkingOpen(false)}
      />
    </div>
  );
}
