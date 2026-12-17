import { useId } from "react";

export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`bg-${id}`} cx="50%" cy="0%" r="120%">
          <stop offset="0%" stopColor="#24203f" />
          <stop offset="55%" stopColor="#12121b" />
          <stop offset="100%" stopColor="#0b0b11" />
        </radialGradient>
        <linearGradient id={`st-${id}`} gradientUnits="userSpaceOnUse" x1="128" y1="128" x2="384" y2="384">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#7c6cf2" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#bg-${id})`} />
      <rect x="6" y="6" width="500" height="500" rx="110" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
      <g fill="none" stroke={`url(#st-${id})`} strokeWidth="40" strokeLinecap="round" strokeLinejoin="round">
        <path d="M128 186 H388" />
        <path d="M196 186 V350" />
        <path d="M316 186 V312 C316 344 340 356 372 344" />
      </g>
      <circle cx="392" cy="388" r="22" fill="#8b7cf6" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <div className="wordmark">
      <span className="wordmark-pi">pi</span>
      <span className="wordmark-mobile">mobile</span>
    </div>
  );
}
