import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2, Smartphone } from "lucide-react";
import type { Connection } from "../types";
import { LogoMark } from "./Logo";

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
}: {
  initialHost?: string;
  initialToken?: string;
  error?: string | null;
  onConnect: (conn: Connection) => void;
}) {
  const [host, setHost] = useState(initialHost || defaultHost());
  const [token, setToken] = useState(initialToken || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error || null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const baseUrl = normalizeHost(host);
    if (!baseUrl) {
      setErr("Endereço inválido. Exemplo: http://192.168.0.10:8787");
      return;
    }
    if (!token.trim()) {
      setErr("Digite o código de pareamento mostrado por /mobile no pi.");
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
      setErr("Não encontrei o Pi Mobile nesse endereço. Confira o IP e se o pi está rodando no computador.");
      return;
    }
    onConnect({ baseUrl, token: token.trim() });
  };

  return (
    <div className="pairing-page">
      <div className="pairing-card">
        <div className="pairing-brand">
          <LogoMark size={76} />
        </div>
        <h1 className="pairing-title">Pi Mobile</h1>
        <p className="pairing-sub">Seu pi local, no seu bolso.</p>

        <form className="pairing-form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Endereço do computador</span>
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
            <span className="field-label">Código de pareamento</span>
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
            {busy ? <Loader2 size={18} className="spin" /> : null}
            <span>{busy ? "Conectando…" : "Conectar"}</span>
            {!busy && <ArrowRight size={17} />}
          </button>
        </form>

        <p className="pairing-hint">
          No computador, rode <code>pi</code> e digite <code>/mobile</code>. O terminal mostra o endereço e o código.
          Os dois precisam estar na mesma rede Wi-Fi.
        </p>

        {!isNativeShell() && (
          <a className="apk-link" href="/pi-mobile.apk" download>
            <Smartphone size={14} /> Baixar app Android (APK)
          </a>
        )}
      </div>
    </div>
  );
}
