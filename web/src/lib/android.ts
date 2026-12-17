import { isNativeShell } from "./background";

const PROMPT_KEY = "pi-mobile.android-install-prompt.v1";
const PROMPT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** True in an Android browser, but not inside the Capacitor APK WebView. */
export function isAndroidBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  if (isNativeShell()) return false;
  const ua = navigator.userAgent || "";
  return /Android/i.test(ua);
}

export function shouldShowAndroidPrompt(now = Date.now()): boolean {
  if (!isAndroidBrowser()) return false;
  try {
    const raw = localStorage.getItem(PROMPT_KEY);
    if (!raw) return true;
    const seenAt = Number(raw);
    return !Number.isFinite(seenAt) || now - seenAt > PROMPT_TTL_MS;
  } catch {
    return true;
  }
}

export function dismissAndroidPrompt(now = Date.now()): void {
  try {
    localStorage.setItem(PROMPT_KEY, String(now));
  } catch {
    /* storage unavailable */
  }
}
