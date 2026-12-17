import { useEffect } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { ANDROID_APK_URL } from "../lib/release";

export function AndroidInstallPrompt({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div className="android-prompt-root">
      <div className="android-prompt-scrim" onClick={onDismiss} />
      <section className="android-prompt-card" role="dialog" aria-modal="true" aria-label="Get the Android app">
        <div className="android-prompt-head">
          <span className="android-prompt-icon">
            <Smartphone size={18} />
          </span>
          <div className="android-prompt-copy">
            <h2>Get the Android app</h2>
            <p>Install Pi Mobile for background notifications and an app icon — or keep using the PWA right here in your browser.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onDismiss}>
            <X size={17} />
          </button>
        </div>

        <div className="android-prompt-actions">
          <a className="primary-btn android-download-btn" href={ANDROID_APK_URL} download rel="noopener noreferrer">
            <Download size={15} /> Download APK from GitHub
          </a>
          <button type="button" className="ghost-btn" onClick={onDismiss}>
            Continue in browser
          </button>
        </div>

        <div className="android-prompt-foot">Direct download from GitHub Releases · Android 6+ · debug build</div>
      </section>
    </div>
  );
}
