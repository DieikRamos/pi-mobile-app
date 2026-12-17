import { useEffect, useState } from "react";
import { AlertCircle, Check, Folder, Loader2, Play, X } from "lucide-react";
import type { ProjectSuggestion } from "../types";
import { homeShorten } from "../lib/format";

export function NewSessionSheet({
  open,
  onClose,
  listProjects,
  createSession,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  listProjects: () => Promise<{ ok: boolean; projects: ProjectSuggestion[] }>;
  createSession: (cwd: string, name?: string) => Promise<{ ok: boolean; sessionId?: string; error?: string }>;
  onCreated: (sessionId: string) => void;
}) {
  const [projects, setProjects] = useState<ProjectSuggestion[]>([]);
  const [cwd, setCwd] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setBusy(false);
    setCwd("");
    setName("");
    setProjects([]);
    void listProjects().then((result) => {
      if (cancelled) return;
      if (result.ok) setProjects(result.projects || []);
    });
    return () => {
      cancelled = true;
    };
  }, [open, listProjects]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const submit = async () => {
    if (busy) return;
    const target = cwd.trim();
    if (!target) {
      setError("Escolha um projeto ou digite a pasta onde o pi deve rodar.");
      return;
    }
    setBusy(true);
    setError(null);
    const result = await createSession(target, name.trim() || undefined);
    if (result.ok && result.sessionId) {
      if (navigator.vibrate) navigator.vibrate(8);
      onCreated(result.sessionId);
      return;
    }
    setBusy(false);
    setError(result.error || "Não foi possível iniciar a sessão.");
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={() => !busy && onClose()} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Nova sessão">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Nova sessão</h2>
            <p>O pi roda no computador e você controla tudo por aqui — inclusive aprovações.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="Fechar">
            <X size={18} />
          </button>
        </header>

        <div className="sheet-body">
          {projects.length > 0 && (
            <div className="project-block">
              <div className="field-label">Projetos recentes</div>
              <div className="project-list">
                {projects.map((project) => {
                  const selected = cwd === project.path;
                  return (
                    <button
                      key={project.path}
                      type="button"
                      className={`project-item ${selected ? "selected" : ""}`}
                      onClick={() => setCwd(project.path)}
                      disabled={busy}
                    >
                      <span className="project-icon">
                        <Folder size={16} />
                      </span>
                      <span className="project-info">
                        <span className="project-name">{project.name}</span>
                        <span className="project-path">{homeShorten(project.path)}</span>
                      </span>
                      {selected && <Check size={15} className="project-check" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="field">
            <span className="field-label">Pasta do projeto</span>
            <input
              className="field-input mono"
              value={cwd}
              onChange={(event) => setCwd(event.target.value)}
              placeholder="~/code-projects/meu-app"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>

          <label className="field">
            <span className="field-label">Nome da sessão (opcional)</span>
            <input
              className="field-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="ex.: refactor auth"
              disabled={busy}
            />
          </label>

          {error && (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <button type="button" className="primary-btn" disabled={busy} onClick={() => void submit()}>
            {busy ? <Loader2 size={18} className="spin" /> : <Play size={16} fill="currentColor" />}
            <span>{busy ? "Iniciando pi…" : "Iniciar sessão"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
