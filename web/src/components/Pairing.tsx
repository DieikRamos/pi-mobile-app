import { useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2, ScanLine, Smartphone, Terminal } from "lucide-react";
import type { Connection } from "../types";
import { LogoMark } from "./Logo";
import { QrCode } from "./QrCode";
import { QrScanner } from "./QrScanner";
import { RELEASES_URL } from "../lib/release";

function isNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as any).Capacitor?.isNativePlatform?.());
}

function defaultHost(): string {
  if (typeof window === "undefined") return "";
  const capacitor = (window as any).Capacitor;
  if (isNativeShell() || capacitor) return "";
  if (window.location.protocol === "http:" || window.location.protocol === "https:") return window.location.origin;
  return "";
}

function parsePairingQr(raw: string): Connection | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
    const token = hash.get("pair") || hash.get("token") || url.searchParams.get("pair") || url.searchParams.get("token");
    if (!token) return null;
    return { baseUrl: url.origin, token };
  } catch {
    return null;
  }
}

function normalizeHost(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  try {
    const url = new URL(value);
    if (!url.hostname) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function Pairing({
  initialHost,
  initialToken,
  error,
  onConnect,
  onCancel,
}: {
  initialHost?: string;
  initialToken?: string;
  error?: string | null;
  onConnect: (conn: Connection) => void;
  onCancel?: () => void;
}) {
  const [host, setHost] = useState(initialHost || defaultHost());
  const [token, setToken] = useState(initialToken || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error || null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const fallbackUrl = typeof window !== "undefined" ? window.location.origin : "http://192.168.0.10:8787";
  const pwaUrl = normalizeHost(host) || fallbackUrl;
  const pairToken = token.trim();
  const qrValue = pairToken ? `${pwaUrl}/#pair=${encodeURIComponent(pairToken)}` : pwaUrl;

  const connectTo = async (rawHost: string, rawToken: string) => {
    if (busy) return;
    const baseUrl = normalizeHost(rawHost);
    if (!baseUrl) {
      setErr("Invalid address. Example: http://192.168.0.10:8787");
      return;
    }
    if (!rawToken.trim()) {
      setErr("Enter the pairing code shown by /mobile in pi.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(4000) });
      const data: any = await res.json().catch(() => null);
      if (!data || data.service !== "pi-mobile-hub") throw new Error("not-hub");
    } catch {
      setBusy(false);
      setErr("Could not find Pi Mobile at that address. Check the IP and that pi is running on the computer.");
      return;
    }
    onConnect({ baseUrl, token: rawToken.trim() });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await connectTo(host, token);
  };

  const handleScan = (value: string) => {
    const parsed = parsePairingQr(value);
    setScannerOpen(false);
    if (!parsed) {
      setErr("That QR code is not a Pi Mobile pairing code.");
      return;
    }
    setHost(parsed.baseUrl);
    setToken(parsed.token);
    void connectTo(parsed.baseUrl, parsed.token);
  };

  return (
    <div className="pairing-page">
      <div className="pairing-shell">
        <div className="pairing-card">
          <header className="pairing-header">
            <LogoMark size={36} />
            <div className="pairing-header-copy">
              <h1 className="pairing-title">Pi Mobile</h1>
              <div className="pairing-kicker">Local developer workspace</div>
            </div>
            {onCancel && (
              <button type="button" className="ghost-btn pairing-back-btn" onClick={onCancel}>
                <ArrowLeft size={14} /> Back
              </button>
            )}
          </header>

          <div className="pairing-intro">
            <h2 className="pairing-heading">Connect to your computer</h2>
            <p className="pairing-sub">Your local coding workspace.</p>
          </div>

          <button
            type="button"
            className="scan-qr-btn"
            onClick={() => {
              setErr(null);
              setScannerOpen(true);
            }}
          >
            <ScanLine size={18} />
            <span>Scan QR code</span>
          </button>

          <div className="pairing-divider" role="separator">
            <span>OR CONNECT MANUALLY</span>
          </div>

          <form className="pairing-form" onSubmit={submit}>
            <label className="field">
              <span className="field-label">Computer address</span>
              <input
                className="field-input mono"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="http://192.168.0.10:8787"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span className="field-label">Pairing code</span>
              <input
                className="field-input code-input mono"
                value={token}
                onChange={(event) => setToken(event.target.value.trim())}
                placeholder="ABC123"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={64}
              />
            </label>

            {err && (
              <div className="pairing-error" role="alert">
                <AlertCircle size={15} />
                <span>{err}</span>
              </div>
            )}

            <button type="submit" className="primary-btn" disabled={busy}>
              {busy ? <Loader2 size={17} className="spin" /> : null}
              <span>{busy ? "Connecting…" : "Connect"}</span>
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>

          <section className="pairing-computer" aria-label="Connect from your computer">
            <div className="pairing-computer-label">
              <Terminal size={14} /> On your computer:
            </div>
            <pre className="pairing-commands">
              <span className="pairing-prompt">$</span> pi{"\n"}
              <span className="pairing-prompt">pi ›</span> /mobile
            </pre>
            <p className="pairing-hint">Local connection. No relay cloud.</p>
          </section>

          {!isNativeShell() && (
            <a className="apk-link" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
              <Smartphone size={14} /> Download Android app (APK) from GitHub
            </a>
          )}
        </div>

        <aside className="connect-card" aria-label="Connect pi on your computer">
          <div className="connect-card-head">
            <div className="connect-window-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="connect-card-title">
              <Terminal size={13} /> Connect pi
            </div>
            <span className="connect-badge">same Wi-Fi · no cloud</span>
          </div>

          <div className="connect-body">
            <div className="connect-steps">
              <div className="connect-step">
                <span className="connect-num">1</span>
                <div className="connect-step-body">
                  <div className="connect-title">Run pi on your computer</div>
                  <code className="connect-code">
                    <span className="connect-prompt">$</span> pi
                  </code>
                </div>
              </div>
              <div className="connect-step">
                <span className="connect-num">2</span>
                <div className="connect-step-body">
                  <div className="connect-title">Inside pi, open the bridge</div>
                  <code className="connect-code">
                    <span className="connect-prompt">pi ›</span> /mobile
                  </code>
                </div>
              </div>
              <div className="connect-step">
                <span className="connect-num">3</span>
                <div className="connect-step-body">
                  <div className="connect-title">Copy the URL and pairing code — or scan the QR</div>
                  <pre className="connect-terminal">{`Pi Mobile — open on your phone on the same Wi-Fi:
http://192.168.0.10:8787/#pair=ABC123

Pairing code: ABC123`}</pre>
                </div>
              </div>
            </div>

            <div className="pairing-qr-card">
              <div className="pairing-qr-frame">
                <QrCode value={qrValue} size={136} label={`QR code to open Pi Mobile at ${pwaUrl}`} />
              </div>
              <div className="pairing-qr-copy">
                <div className="pairing-qr-title">Scan with your phone</div>
                <div className="pairing-qr-url">{pwaUrl.replace(/^https?:\/\//, "")}</div>
                <div className="pairing-qr-note">Opens the PWA · Android browsers offer the APK download</div>
              </div>
            </div>
          </div>

          <div className="connect-foot">Both devices on the same Wi-Fi or VPN · sessions stay on your machine</div>
        </aside>
      </div>
      {scannerOpen && <QrScanner onResult={handleScan} onClose={() => setScannerOpen(false)} />}
    </div>
  );
}
