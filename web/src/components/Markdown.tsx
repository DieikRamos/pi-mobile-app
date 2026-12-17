import { useMemo } from "react";
import { renderMarkdown } from "../lib/markdown";
import { openExternalLink } from "../lib/links";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function Markdown({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text), [text]);

  const handleClick = async (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
    if (anchor) {
      event.preventDefault();
      event.stopPropagation();
      void openExternalLink(anchor.getAttribute("href") || "");
      return;
    }
    const button = target?.closest(".copy-btn") as HTMLButtonElement | null;
    if (!button) return;
    const code = button.closest(".code-block")?.querySelector("code")?.textContent ?? "";
    const ok = await copyText(code);
    const original = button.dataset.label || button.textContent || "Copiar";
    button.dataset.label = original;
    button.textContent = ok ? "Copiado" : "Falhou";
    button.classList.toggle("copied", ok);
    window.setTimeout(() => {
      button.textContent = original;
      button.classList.remove("copied");
    }, 1400);
  };

  return <div className="md" onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />;
}
