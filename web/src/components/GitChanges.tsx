import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Copy, GitBranch, Loader2, RefreshCw, X } from "lucide-react";
import type { GitDiffData, SessionSummary } from "../types";
import { baseName, homeShorten } from "../lib/format";
import { copyText } from "../lib/clipboard";

function diffLineClass(line: string): string {
  if (
    line.startsWith("diff --git ") ||
    line.startsWith("index ") ||
    line.startsWith("new file mode") ||
    line.startsWith("deleted file mode") ||
    line.startsWith("similarity index") ||
    line.startsWith("rename from") ||
    line.startsWith("rename to") ||
    line.startsWith("--- ") ||
    line.startsWith("+++ ")
  ) {
    return "meta";
  }
  if (line.startsWith("@@")) return "hunk";
  if (line.startsWith("+")) return "add";
  if (line.startsWith("-")) return "del";
  return "context";
}

export function GitChangesSheet({
  open,
  session,
  getGitDiff,
  onClose,
}: {
  open: boolean;
  session: SessionSummary | null;
  getGitDiff: (sessionId: string) => Promise<{ ok: boolean; data?: GitDiffData; error?: string }>;
  onClose: () => void;
}) {
  const [data, setData] = useState<GitDiffData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [copied, setCopied] = useState(false);

  const sessionId = session?.id || "";
  const cwd = session?.cwd || "";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !sessionId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCopied(false);
    void getGitDiff(sessionId).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok && result.data) {
        setData(result.data);
        setError(result.data.error || null);
      } else {
        setData(null);
        setError(result.error || "Could not read git changes.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, sessionId, refreshTick, getGitDiff]);

  const lines = useMemo(() => (data?.diff ? data.diff.split("\n") : []), [data?.diff]);

  if (!open) return null;

  const copyDiff = async () => {
    if (!data?.diff) return;
    const ok = await copyText(data.diff);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet git-sheet" role="dialog" aria-modal="true" aria-label="Git changes">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Git changes</h2>
            <p>{cwd ? `${baseName(cwd)} · ${homeShorten(cwd)}` : "Session working folder"}</p>
          </div>
          <div className="git-sheet-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setRefreshTick((value) => value + 1)}
              disabled={loading}
              aria-label="Refresh git changes"
              title="Refresh"
            >
              <RefreshCw size={16} className={loading ? "spin" : ""} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={17} />
            </button>
          </div>
        </header>

        <div className="sheet-body git-sheet-body">
          {loading && !data ? (
            <div className="git-state">
              <Loader2 size={16} className="spin" /> Reading git changes…
            </div>
          ) : error && !data ? (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          ) : data ? (
            <>
              <div className="git-summary">
                <span className="git-branch">
                  <GitBranch size={13} /> {data.branch}
                </span>
                {data.tracking && <span className="git-tracking">{data.tracking}</span>}
                <span className={`git-count ${data.clean ? "clean" : ""}`}>
                  {data.clean
                    ? "Working tree clean"
                    : `${data.files.length} changed ${data.files.length === 1 ? "file" : "files"}`}
                </span>
                {data.diff.trim() && (
                  <button
                    type="button"
                    className={`copy-btn git-copy-btn ${copied ? "copied" : ""}`}
                    onClick={() => void copyDiff()}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? "Copied" : "Copy diff"}
                  </button>
                )}
              </div>

              {error && (
                <div className="git-note" role="status">
                  <AlertCircle size={13} /> {error}
                </div>
              )}

              {data.files.length > 0 && (
                <div className="git-file-list" aria-label="Changed files">
                  {data.files.map((file) => (
                    <div key={file.path} className="git-file-row">
                      <span className="git-file-status" title={file.staged ? "Staged" : "Unstaged"}>
                        {file.status === "??" ? "U" : file.status}
                      </span>
                      <span className="git-file-path">{file.path}</span>
                      {file.staged && <span className="git-file-tag">staged</span>}
                    </div>
                  ))}
                </div>
              )}

              {data.diff.trim() ? (
                <div className="git-diff-wrap">
                  <pre className="git-diff" aria-label="Git diff output">
                    <code>
                      {lines.map((line, index) => (
                        <span key={index} className={`git-diff-line ${diffLineClass(line)}`}>
                          {line || " "}
                        </span>
                      ))}
                    </code>
                  </pre>
                  {data.truncated && (
                    <div className="git-note">Diff is large — showing the first part.</div>
                  )}
                </div>
              ) : data.files.length > 0 ? (
                <div className="git-state">No textual diff to display{data.files.some((file) => file.status === "??") ? " — untracked files are not shown in diffs." : "."}</div>
              ) : null}
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}
