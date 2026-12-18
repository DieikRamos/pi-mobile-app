import { useEffect, useState } from "react";
import { AlertCircle, CheckSquare, FolderOpen, Square, X } from "lucide-react";
import { homeShorten } from "../lib/format";

export type ProjectVisibilityItem = { path: string; name: string; count: number };

export function ProjectsSheet({
  open,
  onClose,
  projects,
  hiddenProjects,
  onSetHidden,
}: {
  open: boolean;
  onClose: () => void;
  projects: ProjectVisibilityItem[];
  hiddenProjects: string[];
  onSetHidden: (path: string, hidden: boolean) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hiddenSet = new Set(hiddenProjects);

  useEffect(() => {
    if (!open) return;
    setBusyPath(null);
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyPath) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busyPath, onClose]);

  if (!open) return null;

  const toggle = async (project: ProjectVisibilityItem) => {
    if (busyPath) return;
    setBusyPath(project.path);
    setError(null);
    const result = await onSetHidden(project.path, !hiddenSet.has(project.path));
    setBusyPath(null);
    if (!result.ok) setError(result.error || "Could not update project visibility.");
  };

  const showAll = async () => {
    if (busyPath || hiddenProjects.length === 0) return;
    setBusyPath("__all__");
    setError(null);
    for (const projectPath of hiddenProjects) {
      const result = await onSetHidden(projectPath, false);
      if (!result.ok) {
        setError(result.error || "Could not update project visibility.");
        break;
      }
    }
    setBusyPath(null);
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={() => !busyPath && onClose()} />
      <section className="sheet projects-sheet" role="dialog" aria-modal="true" aria-label="Visible projects">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Visible projects</h2>
            <p>Choose which project folders appear in this workspace. Hidden projects stay on the hub and can be shown again anytime.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={Boolean(busyPath)}
            aria-label="Close"
          >
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body">
          {error && (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}
          {projects.length === 0 ? (
            <div className="picker-state">No project folders yet. Start a session on the Pi computer.</div>
          ) : (
            <div className="project-visibility-list">
              {projects.map((project) => {
                const hidden = hiddenSet.has(project.path);
                return (
                  <button
                    key={project.path}
                    type="button"
                    className={`project-visibility-row ${hidden ? "hidden-project" : ""}`.trim()}
                    onClick={() => void toggle(project)}
                    disabled={Boolean(busyPath)}
                    aria-pressed={!hidden}
                    aria-label={`${hidden ? "Show" : "Hide"} ${project.name}`}
                  >
                    <span className="project-visibility-check" aria-hidden="true">
                      {hidden ? <Square size={16} /> : <CheckSquare size={16} />}
                    </span>
                    <span className="project-visibility-icon" aria-hidden="true">
                      <FolderOpen size={15} />
                    </span>
                    <span className="project-visibility-body">
                      <span className="project-visibility-name">{project.name}</span>
                      <span className="project-visibility-path">{homeShorten(project.path)}</span>
                    </span>
                    <span className="project-visibility-meta">
                      <span className="project-visibility-state">{hidden ? "Hidden" : "Shown"}</span>
                      <span className="project-visibility-count">
                        {project.count} {project.count === 1 ? "session" : "sessions"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="projects-sheet-foot">
            <span className="projects-hidden-count">
              {hiddenProjects.length === 0
                ? "All projects shown"
                : `${hiddenProjects.length} hidden`}
            </span>
            {hiddenProjects.length > 0 && (
              <button
                type="button"
                className="ghost-btn"
                onClick={() => void showAll()}
                disabled={Boolean(busyPath)}
              >
                Show all projects
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
