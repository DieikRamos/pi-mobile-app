import { openExternalLink } from "../lib/links";

const URL_PATTERN = /(https?:\/\/[^\s<>"'`]+|mailto:[^\s<>"'`]+)/gi;
const TRAILING_PUNCTUATION = /[),.;:!?]+$/;

type Segment = { type: "text" | "link"; value: string };

function splitLinks(text: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const index = match.index ?? 0;
    let url = match[0];
    const trailing = url.match(TRAILING_PUNCTUATION)?.[0] || "";
    if (trailing) url = url.slice(0, -trailing.length);
    if (!url) continue;
    if (index > lastIndex) segments.push({ type: "text", value: text.slice(lastIndex, index) });
    segments.push({ type: "link", value: url });
    if (trailing) segments.push({ type: "text", value: trailing });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) segments.push({ type: "text", value: text.slice(lastIndex) });
  return segments;
}

/** Plain text with clickable http(s)/mailto links (thinking blocks, tool output). */
export function LinkifiedText({ text }: { text: string }) {
  if (!text) return null;
  const segments = splitLinks(text);
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "link" ? (
          <a
            key={index}
            className="text-link"
            href={segment.value}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void openExternalLink(segment.value);
            }}
          >
            {segment.value}
          </a>
        ) : (
          <span key={index}>{segment.value}</span>
        ),
      )}
    </>
  );
}
