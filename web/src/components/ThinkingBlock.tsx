import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { LinkifiedText } from "./LinkifiedText";

export function ThinkingBlock({ text, active, redacted }: { text: string; active?: boolean; redacted?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`thinking ${open ? "open" : ""} ${active ? "active" : ""}`}>
      <button
        type="button"
        className="thinking-head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="thinking-dot" aria-hidden="true" />
        <span className="thinking-label">{active ? "Thinking" : "Reasoning"}</span>
        <ChevronDown size={14} className="thinking-chev" />
      </button>
      {open && (
        <div className="thinking-body">
          {text ? <LinkifiedText text={text} /> : redacted ? "Hidden reasoning" : "…"}
        </div>
      )}
    </div>
  );
}
