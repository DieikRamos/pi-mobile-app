export function normalizeSelectedText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatQuotedPrompt(quote: string, reply: string): string {
  const normalized = normalizeSelectedText(quote);
  const quoted = normalized
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
  const body = reply.trim();
  return body ? `${quoted}\n\n${body}` : quoted;
}
