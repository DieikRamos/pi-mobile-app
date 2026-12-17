import { Browser } from "@capacitor/browser";
import { isNativeShell, openNativeUrl } from "./background";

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
 * Open a link outside the app: in the Android shell the custom native plugin
 * launches the system browser via Intent (with Capacitor Browser as backup);
 * the PWA opens a new tab. Never navigates the WebView itself away from chat.
 */
export async function openExternalLink(href: string): Promise<boolean> {
  const url = safeExternalUrl(href);
  if (!url) return false;

  if (isNativeShell()) {
    if (await openNativeUrl(url)) return true;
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
