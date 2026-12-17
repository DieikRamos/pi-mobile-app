import { Wifi, WifiOff } from "lucide-react";
import type { Connection } from "../types";

export function HostCard({
  conn,
  hostname,
  online,
  onUnpair,
  compact,
}: {
  conn: Connection;
  hostname?: string;
  online: boolean;
  onUnpair: () => void;
  compact?: boolean;
}) {
  const display = conn.baseUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return (
    <div className={`host-card ${compact ? "compact" : ""} ${online ? "online" : "offline"}`}>
      <div className="host-icon">{online ? <Wifi size={16} /> : <WifiOff size={16} />}</div>
      <div className="host-info">
        <div className="host-name">{online ? `Connected to ${hostname || "your pi"}` : "Reconnecting to pi…"}</div>
        <div className="host-url">{display}</div>
      </div>
      <button type="button" className="host-action" onClick={onUnpair}>
        Change
      </button>
    </div>
  );
}
