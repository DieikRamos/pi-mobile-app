import { useMemo } from "react";
import { renderMarkdown } from "../lib/markdown";
import { openExternalLink } from "../lib/links";
import { copyText } from "../lib/clipboard";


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
    const original = button.dataset.label || button.textContent || "Copy";
    button.dataset.label = original;
    button.textContent = ok ? "Copied" : "Failed";
    button.classList.toggle("copied", ok);
    window.setTimeout(() => {
      button.textContent = original;
      button.classList.remove("copied");
    }, 1400);
  };

  return <div className="md" onClick={handleClick} dangerouslySetInnerHTML={{ __html: html }} />;
}
