import { useEffect } from "react";
import { Check, Laptop, Plus, Trash2, X } from "lucide-react";
import type { ConnectionProfile } from "../types";
import { relativeTime } from "../lib/format";

export function ComputersSheet({
  open,
  onClose,
  profiles,
  activeBaseUrl,
  activeHostname,
  online,
  onSwitch,
  onAdd,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  profiles: ConnectionProfile[];
  activeBaseUrl: string;
  activeHostname?: string;
  online: boolean;
  onSwitch: (baseUrl: string) => void;
  onAdd: () => void;
  onRemove: (baseUrl: string) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet computers-sheet" role="dialog" aria-modal="true" aria-label="Computers">
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>Computers</h2>
            <p>Switch between paired Pi hubs, or pair another computer on your network.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body">
          {profiles.length === 0 ? (
            <div className="picker-state">No paired computers yet.</div>
          ) : (
            <div className="computer-list">
              {profiles.map((profile) => {
                const current = profile.baseUrl === activeBaseUrl;
                const name = current
                  ? activeHostname || profile.hostname || profile.label || "Pi computer"
                  : profile.hostname || profile.label || "Pi computer";
                const url = profile.baseUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
                return (
                  <div key={profile.baseUrl} className={`computer-row ${current ? "current" : ""}`}>
                    <button
                      type="button"
                      className="computer-open"
                      onClick={() => (current ? onClose() : onSwitch(profile.baseUrl))}
                      aria-current={current ? "true" : undefined}
                      aria-label={current ? `${name} (current computer)` : `Switch to ${name}`}
                    >
                      <span className={`computer-icon ${current && online ? "online" : ""}`}>
                        <Laptop size={16} />
                      </span>
                      <span className="computer-info">
                        <span className="computer-name">{name}</span>
                        <span className="computer-url">{url}</span>
                        {current ? (
                          <span className="computer-state">{online ? "Connected" : "Reconnecting"}</span>
                        ) : profile.lastConnectedAt ? (
                          <span className="computer-state muted">Last used {relativeTime(profile.lastConnectedAt)}</span>
                        ) : null}
                      </span>
                      {current && (
                        <span className="computer-current">
                          <Check size={13} /> Current
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="icon-btn computer-remove"
                      onClick={() => onRemove(profile.baseUrl)}
                      aria-label={`Remove ${name}`}
                      title="Remove computer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" className="primary-btn computer-add-btn" onClick={onAdd}>
            <Plus size={15} /> Pair another computer
          </button>
        </div>
      </section>
    </div>
  );
}
