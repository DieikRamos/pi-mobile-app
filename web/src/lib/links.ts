import { Browser } from "@capacitor/browser";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Resolve a markdown href to a safe external URL, or null when it must not be opened. */
export function safeExternalUrl(href: string): string | null {
  const value = String(href || "").trim();
  if (!value) return null;
  try {
    const url = new URL(value, window.location.href);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Open a link outside the app: the native shell uses Capacitor Browser
 * (system browser / custom tab) and the PWA opens a new tab. Never navigates
 * the WebView itself away from the chat.
 */
export async function openExternalLink(href: string): Promise<boolean> {
  const url = safeExternalUrl(href);
  if (!url) return false;

  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    try {
      await Browser.open({ url });
      return true;
    } catch {
      /* plugin unavailable (e.g. plain web test): fall back to window.open */
    }
  }

  try {
    window.open(url, "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return false;
  }
}
