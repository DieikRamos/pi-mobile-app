export const MAX_ATTACHMENTS = 4;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const KEEP_ORIGINAL_BYTES = 1_500_000;

const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export type PreparedImage = {
  kind: "image";
  id: string;
  name: string;
  data: string;
  mimeType: string;
  preview: string;
  width: number;
  height: number;
  bytes: number;
};

function nextId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `img_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function normalizeMime(type: string): string {
  const value = (type || "").toLowerCase();
  return value === "image/jpg" ? "image/jpeg" : value;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

function splitDataUrl(dataUrl: string): string {
  const index = dataUrl.indexOf(",");
  return index >= 0 ? dataUrl.slice(index + 1) : dataUrl;
}

type DecodedImage = { source: CanvasImageSource; width: number; height: number; close?: () => void };

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Unsupported image format"));
      element.src = url;
    });
    return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasDataUrl(image: DecodedImage, mimeType: string, quality: number): string {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image");
  if (mimeType === "image/jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(image.source, 0, 0, width, height);
  return canvas.toDataURL(mimeType, quality);
}

function inspectDataUrl(dataUrl: string): { mimeType: string; data: string; bytes: number } {
  const match = /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.*)$/s.exec(dataUrl);
  const mimeType = normalizeMime(match?.[1] || "image/png");
  const data = match?.[2] || splitDataUrl(dataUrl);
  let bytes = 0;
  try {
    bytes = Math.floor((data.length * 3) / 4);
  } catch {
    bytes = data.length;
  }
  return { mimeType, data, bytes };
}

/**
 * Prepare an image picked on the phone for a pi prompt:
 * validates the format, keeps small originals untouched and resizes/compresses
 * large or oversized images so the WebSocket payload stays small.
 */
export async function prepareImageFile(file: File): Promise<PreparedImage> {
  const originalMime = normalizeMime(file.type);
  if (!originalMime.startsWith("image/")) throw new Error("Only images can be attached");
  if (!ALLOWED_MIME.has(originalMime)) {
    throw new Error(`Unsupported format (${originalMime || "unknown"}). Use PNG, JPEG, WebP or GIF.`);
  }
  if (file.size > MAX_SOURCE_BYTES) throw new Error("Image too large (maximum 20 MB)");

  const id = nextId();
  const name = file.name || "image";

  // Animated GIFs cannot be resized without losing animation; keep small ones as-is.
  if (originalMime === "image/gif" && file.size <= 2_500_000) {
    const dataUrl = await readAsDataUrl(file);
    const parsed = inspectDataUrl(dataUrl);
    return {
      kind: "image",
      id,
      name,
      data: parsed.data,
      mimeType: "image/gif",
      preview: `data:image/gif;base64,${parsed.data}`,
      width: 0,
      height: 0,
      bytes: file.size,
    };
  }

  const image = await decodeImage(file);
  try {
    if (!image.width || !image.height) throw new Error("Invalid image");
    const needsResize = Math.max(image.width, image.height) > MAX_DIMENSION;
    // Small screenshots/photos within the limit are sent byte-for-byte.
    if (!needsResize && file.size <= KEEP_ORIGINAL_BYTES) {
      const dataUrl = await readAsDataUrl(file);
      const parsed = inspectDataUrl(dataUrl);
      return {
        kind: "image",
        id,
        name,
        data: parsed.data,
        mimeType: parsed.mimeType,
        preview: `data:${parsed.mimeType};base64,${parsed.data}`,
        width: image.width,
        height: image.height,
        bytes: file.size,
      };
    }

    // PNG screenshots keep their sharp text when possible; fall back to JPEG if huge.
    let outMime = originalMime === "image/png" ? "image/png" : "image/jpeg";
    let dataUrl = canvasDataUrl(image, outMime, 0.88);
    let parsed = inspectDataUrl(dataUrl);
    if (outMime === "image/png" && parsed.bytes > 2_200_000) {
      outMime = "image/jpeg";
      dataUrl = canvasDataUrl(image, outMime, 0.85);
      parsed = inspectDataUrl(dataUrl);
    }
    if (outMime === "image/jpeg" && parsed.bytes > 2_500_000) {
      dataUrl = canvasDataUrl(image, outMime, 0.72);
      parsed = inspectDataUrl(dataUrl);
    }
    const scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));
    return {
      kind: "image",
      id,
      name,
      data: parsed.data,
      mimeType: parsed.mimeType,
      preview: `data:${parsed.mimeType};base64,${parsed.data}`,
      width: Math.round(image.width * scale),
      height: Math.round(image.height * scale),
      bytes: parsed.bytes,
    };
  } finally {
    image.close?.();
  }
}
