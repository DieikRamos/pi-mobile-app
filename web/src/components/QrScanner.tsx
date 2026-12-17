import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AlertCircle, Image as ImageIcon, Loader2, X } from "lucide-react";

function decodeImageData(source: CanvasImageSource, width: number, height: number): string | null {
  if (!width || !height) return null;
  const scale = Math.min(1, 1024 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h);
  return jsQR(image.data, w, h, { inversionAttempts: "attemptBoth" })?.data || null;
}

async function decodeQrFile(file: File): Promise<string | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        return decodeImageData(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close?.();
      }
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("image load failed"));
      element.src = url;
    });
    return decodeImageData(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function QrScanner({ onResult, onClose }: { onResult: (value: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const onResultRef = useRef(onResult);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onResultRef.current = onResult;
    onCloseRef.current = onClose;
  }, [onResult, onClose]);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let stream: MediaStream | null = null;

    const stop = () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    const scanFrame = () => {
      const video = videoRef.current;
      if (stopped || !video || video.readyState < 2 || !video.videoWidth) return;
      try {
        const result = decodeImageData(video, video.videoWidth, video.videoHeight);
        if (result) {
          stop();
          onResultRef.current(result);
        }
      } catch {
        /* frame not ready */
      }
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setError("Live camera scanning needs HTTPS or the Android app. You can still choose a QR image below.");
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = media;
        await video.play().catch(() => undefined);
        setStarting(false);
        timer = window.setInterval(scanFrame, 160);
      } catch {
        if (stopped) return;
        setStarting(false);
        setError("Camera access was blocked. Allow camera permission or choose a QR image below.");
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    void start();

    return () => {
      stop();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const result = await decodeQrFile(file);
      if (result) onResult(result);
      else setError("No QR code found in that image. Try a clearer screenshot.");
    } catch {
      setError("Could not read that image. Try a PNG or JPEG screenshot of the QR code.");
    }
  };

  return (
    <div className="qr-scanner-root">
      <div className="qr-scanner-scrim" onClick={onClose} />
      <section className="qr-scanner-card" role="dialog" aria-modal="true" aria-label="Scan pairing QR code">
        <header className="qr-scanner-head">
          <div>
            <h2>Scan QR code</h2>
            <p>Point your camera at the QR code printed by <code>/mobile</code> or shown on the computer.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="qr-scanner-view">
          <video ref={videoRef} className="qr-scanner-video" muted playsInline />
          <div className="qr-scanner-frame" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          {starting && (
            <div className="qr-scanner-status">
              <Loader2 size={16} className="spin" /> Starting camera…
            </div>
          )}
        </div>

        {error && (
          <div className="pairing-error" role="alert">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <div className="qr-scanner-actions">
          <input
            ref={fileInputRef}
            className="qr-scanner-file-input"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleFile(file);
            }}
          />
          <button type="button" className="ghost-btn" onClick={() => fileInputRef.current?.click()}>
            <ImageIcon size={15} /> Choose QR image
          </button>
        </div>
      </section>
    </div>
  );
}
