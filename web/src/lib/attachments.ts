import { prepareImageFile, type PreparedImage } from "./images";

export const MAX_ATTACHMENTS = 4;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TOTAL_ATTACHMENT_BYTES = 18 * 1024 * 1024;

const INLINE_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export type PreparedFile = {
  kind: "file";
  id: string;
  name: string;
  mimeType: string;
  data: string;
  bytes: number;
};

export type PreparedAttachment = PreparedImage | PreparedFile;

function nextId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `file_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function isInlineImage(file: File): boolean {
  const mime = (file.type || "").toLowerCase();
  return INLINE_IMAGE_MIME.has(mime === "image/jpg" ? "image/jpeg" : mime);
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

export function formatAttachmentBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Prepare any picked/dropped/pasted file for a prompt:
 * - PNG/JPEG/WebP/GIF images use the existing resize/compress pipeline so
 *   models can see them inline.
 * - Every other file type is kept byte-for-byte (up to 10 MB) and uploaded to
 *   the hub, which saves it on the computer and includes its path in the prompt.
 */
export async function prepareAttachmentFile(file: File): Promise<PreparedAttachment> {
  if (isInlineImage(file)) return prepareImageFile(file);

  const name = (file.name || "file").trim() || "file";
  if (file.size === 0) throw new Error(`File is empty: ${name}`);
  if (file.size > MAX_FILE_BYTES) throw new Error(`File too large (maximum 10 MB): ${name}`);
  const dataUrl = await readAsDataUrl(file);
  const comma = dataUrl.indexOf(",");
  const data = comma >= 0 ? dataUrl.slice(comma + 1) : "";
  if (!data) throw new Error(`Could not read file: ${name}`);
  const mimeType = ((file.type || "").trim().toLowerCase() || "application/octet-stream").slice(0, 120);
  return {
    kind: "file",
    id: nextId(),
    name: name.slice(0, 180),
    mimeType,
    data,
    bytes: file.size,
  };
}
