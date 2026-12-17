import { useEffect, useRef, useState } from "react";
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
  const [activeIndex, setActiveIndex] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setActiveIndex(0);
    }
    return () => {
      if (previousFocusRef.current?.focus) previousFocusRef.current.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter(
        (item) => item.label.toLowerCase().includes(q) || (item.sub || "").toLowerCase().includes(q),
      )
    : items;

  useEffect(() => {
    setActiveIndex(0);
  }, [query, items.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (busyKey || filtered.length === 0) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % filtered.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + filtered.length) % filtered.length);
      } else if (event.key === "Enter" && !event.isComposing) {
        const target = event.target as HTMLElement | null;
        if (target?.tagName !== "BUTTON" && target?.tagName !== "A") {
          event.preventDefault();
          const item = filtered[Math.min(activeIndex, filtered.length - 1)];
          if (item) onPick(item.key);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, busyKey, filtered, activeIndex, onPick]);

  if (!open) return null;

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
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </header>

        <div className="sheet-body">
          {searchable && (
            <div className="picker-search">
              <Search size={15} />
              <input
                ref={searchRef}
                className="picker-search-input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder || "Search…"}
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
              <Loader2 size={16} className="spin" /> Loading…
            </div>
          ) : filtered.length === 0 ? (
            <div className="picker-state">{emptyText || "Nothing found."}</div>
          ) : (
            <div className="picker-list" role="listbox">
              {filtered.map((item, index) => (
                <button
                  key={item.key}
                  type="button"
                  role="option"
                  aria-selected={item.selected}
                  className={`picker-item ${item.selected ? "selected" : ""} ${
                    index === activeIndex ? "active" : ""
                  }`}
                  disabled={Boolean(busyKey)}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => onPick(item.key)}
                >
                  <span className="picker-item-body">
                    <span className="picker-label">{item.label}</span>
                    {item.sub && <span className="picker-sub">{item.sub}</span>}
                  </span>
                  {busyKey === item.key ? (
                    <Loader2 size={15} className="spin picker-check" />
                  ) : item.selected ? (
                    <span className="picker-selected">
                      <Check size={14} className="picker-check" /> <span>Current</span>
                    </span>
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
