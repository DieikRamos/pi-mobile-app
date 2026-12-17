import { useEffect, useState } from "react";
import { AlertCircle, Check, Loader2, Search, X } from "lucide-react";

export type ChoiceItem = { key: string; label: string; sub?: string; selected?: boolean; badge?: string };

export function ChoiceSheet({
  open,
  title,
  subtitle,
  items,
  loading,
  error,
  searchable,
  searchPlaceholder,
  emptyText,
  busyKey,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  items: ChoiceItem[];
  loading?: boolean;
  error?: string | null;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  busyKey?: string | null;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter(
        (item) => item.label.toLowerCase().includes(q) || (item.sub || "").toLowerCase().includes(q),
      )
    : items;

  return (
    <div className="sheet-root">
      <div className="scrim" onClick={onClose} />
      <section className="sheet picker-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" />
        <header className="sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </header>

        <div className="sheet-body">
          {searchable && (
            <div className="picker-search">
              <Search size={15} />
              <input
                className="picker-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder || "Buscar…"}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          )}

          {error && (
            <div className="pairing-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="picker-state">
              <Loader2 size={16} className="spin" /> Carregando…
            </div>
          ) : filtered.length === 0 ? (
            <div className="picker-state">{emptyText || "Nada encontrado."}</div>
          ) : (
            <div className="picker-list">
              {filtered.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`picker-item ${item.selected ? "selected" : ""}`}
                  disabled={Boolean(busyKey)}
                  onClick={() => onPick(item.key)}
                >
                  <span className="picker-item-body">
                    <span className="picker-label">{item.label}</span>
                    {item.sub && <span className="picker-sub">{item.sub}</span>}
                  </span>
                  {busyKey === item.key ? (
                    <Loader2 size={15} className="spin picker-check" />
                  ) : item.selected ? (
                    <Check size={15} className="picker-check" />
                  ) : item.badge ? (
                    <span className="palette-src src-builtin">{item.badge}</span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
