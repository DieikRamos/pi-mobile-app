import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Image as ImageIcon, X } from "lucide-react";
import type { ContentBlock } from "../types";

type ImageContent = Extract<ContentBlock, { type: "image" }>;

/** Build a data URL from pi's ImageContent, tolerating nested provider-style payloads. */
export function imageBlockSrc(block: ImageContent): string | null {
  const source = block.source;
  const data = block.data || source?.data;
  if (!data) return null;
  if (/^(data:|blob:|https?:)/i.test(data)) return data;
  const mimeType = block.mimeType || source?.mimeType || source?.media_type || "image/png";
  return `data:${mimeType};base64,${data}`;
}

function imageLabel(block: ImageContent): string {
  const mime = block.mimeType || block.source?.mimeType || block.source?.media_type || "image/png";
  return mime.replace(/^image\//, "").toUpperCase();
}

export function ImageBlock({
  block,
  className = "",
  alt = "imagem",
}: {
  block: ImageContent;
  className?: string;
  alt?: string;
}) {
  const [open, setOpen] = useState(false);
  const src = imageBlockSrc(block);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!src) {
    return (
      <div className="image-placeholder">
        <ImageIcon size={14} /> imagem {imageLabel(block)}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`image-thumb ${className}`.trim()}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        aria-label="Ampliar imagem"
      >
        <img className="msg-image" src={src} alt={alt} loading="lazy" draggable={false} />
      </button>
      {open &&
        createPortal(
          <div
            className="image-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Imagem ampliada"
            onClick={() => setOpen(false)}
          >
            <button
              type="button"
              className="image-lightbox-close"
              onClick={() => setOpen(false)}
              aria-label="Fechar imagem"
            >
              <X size={18} />
            </button>
            <img src={src} alt={alt} onClick={(event) => event.stopPropagation()} draggable={false} />
          </div>,
          document.body,
        )}
    </>
  );
}
