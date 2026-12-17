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

const LINK_SCHEMES = /^(https?|mailto|tel|ftp)$/i;

function sanitizeMarkdownUrl(value: string, kind: "link" | "image"): string | null {
  const href = String(value || "").trim().replace(/[\x00-\x1f\x7f]/g, "");
  if (!href) return null;
  const scheme = href.match(/^([A-Za-z][A-Za-z0-9+.-]*):/);
  if (scheme) {
    if (LINK_SCHEMES.test(scheme[1]) || scheme[1].toLowerCase() === "blob") return href;
    if (kind === "image" && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(href)) return href;
    return null;
  }
  // Relative URLs / local paths are only meaningful for images inside markdown;
  // link clicks are resolved against the app origin and opened externally.
  return href;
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

renderer.link = function (this: any, { href, title, tokens }: any) {
  const safe = sanitizeMarkdownUrl(href, "link");
  const inner = this?.parser?.parseInline?.(tokens) ?? escapeHtml(tokens?.[0]?.text || href || "");
  if (!safe) return inner;
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
  return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer"${titleAttr}>${inner}</a>`;
};

renderer.image = function ({ href, title, text }: any) {
  const safe = sanitizeMarkdownUrl(href, "image");
  if (!safe) return escapeHtml(text || "");
  const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
  return `<img src="${escapeHtml(safe)}" alt="${escapeHtml(text || "")}" loading="lazy"${titleAttr} />`;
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
    ADD_ATTR: ["target", "loading"],
    FORBID_TAGS: ["style", "form", "input", "iframe", "script"],
    FORBID_ATTR: ["style"],
  });
}
