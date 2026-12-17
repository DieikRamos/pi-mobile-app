import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** Inline SVG QR code (no network request) with a white quiet zone. */
export function QrCode({ value, size = 136, label }: { value: string; size?: number; label?: string }) {
  const { count, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const modules = qr.getModuleCount();
    let commands = "";
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) commands += `M${col} ${row}h1v1h-1z`;
      }
    }
    return { count: modules, path: commands };
  }, [value]);

  const margin = 3;
  const total = count + margin * 2;
  return (
    <svg
      className="qr-code"
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      role="img"
      aria-label={label || `QR code for ${value}`}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#ffffff" />
      <g transform={`translate(${margin} ${margin})`}>
        <path d={path} fill="#0b0b11" />
      </g>
    </svg>
  );
}
