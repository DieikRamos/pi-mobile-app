import { marked } from "marked";
import DOMPurify from "dompurify";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const renderer = new marked.Renderer();

renderer.code = function ({ text, lang }: { text: string; lang?: string }) {
  const label = (lang || "").trim().split(/\s+/)[0] || "code";
  return (
    `<div class="code-block">` +
    `<div class="code-head"><span class="code-lang">${escapeHtml(label)}</span>` +
    `<button type="button" class="copy-btn">Copiar</button></div>` +
    `<pre><code>${escapeHtml(text)}</code></pre>` +
    `</div>`
  );
};

renderer.codespan = function ({ text }: { text: string }) {
  return `<code class="inline-code">${escapeHtml(text)}</code>`;
};

marked.setOptions({
  renderer,
  gfm: true,
  breaks: true,
});

export function renderMarkdown(source: string): string {
  if (!source) return "";
  let raw = "";
  try {
    raw = marked.parse(source, { async: false }) as string;
  } catch {
    raw = `<p>${escapeHtml(source)}</p>`;
  }
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "iframe", "script"],
    FORBID_ATTR: ["style"],
  });
}
