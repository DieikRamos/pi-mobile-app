import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { LinkifiedText } from "./LinkifiedText";

export function ThinkingBlock({ text, active, redacted }: { text: string; active?: boolean; redacted?: boolean }) {
  const [open, setOpen] = useState(Boolean(active));
  const wasActive = useRef(Boolean(active));

  useEffect(() => {
    if (active && !wasActive.current) setOpen(true);
    wasActive.current = Boolean(active);
  }, [active]);

  const chars = text ? text.length : 0;

  return (
    <div className={`thinking ${open ? "open" : ""} ${active ? "active" : ""}`}>
      <button type="button" className="thinking-head" onClick={() => setOpen((value) => !value)}>
        <span className="thinking-dot" />
        <span className="thinking-label">{active ? "Pensando" : "Raciocínio"}</span>
        <span className="thinking-meta">
          {redacted && !chars ? "oculto" : chars ? `${chars.toLocaleString("pt-BR")} caracteres` : "…"}
        </span>
        <ChevronDown size={14} className="thinking-chev" />
      </button>
      {open && (
        <div className="thinking-body">
          {text ? <LinkifiedText text={text} /> : "…"}
        </div>
      )}
    </div>
  );
}
