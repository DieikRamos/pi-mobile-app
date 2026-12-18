import { useId } from "react";

/**
 * Pi Mobile mark — a terminal prompt, signal waves and the pi glyph.
 * Flat violet-on-surface identity (no decorative gradients).
 */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const clip = `clip-${id}`;
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <rect width="512" height="512" rx="112" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="512" height="512" fill="#17191D" />
        <rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#2C3037" strokeWidth="4" />
        <g fill="none" stroke="#A99AFB" strokeLinecap="round" strokeLinejoin="round">
          {/* terminal window */}
          <path d="M126 182 V142 Q126 108 160 108 H312 Q346 108 346 142 V182" strokeWidth="20" />
          {/* prompt */}
          <path d="M158 136 L178 150 L158 164" strokeWidth="15" />
          <path d="M194 164 H224" strokeWidth="15" />
          {/* signal waves */}
          <path d="M368 96 Q390 120 368 144" strokeWidth="18" />
          <path d="M400 74 Q436 120 400 166" strokeWidth="18" />
          {/* pi glyph */}
          <path d="M112 238 H400" strokeWidth="40" />
          <path d="M176 238 Q164 330 126 402" strokeWidth="40" />
          <path d="M316 238 V340 Q316 384 360 384 Q380 384 396 370" strokeWidth="40" />
        </g>
      </g>
    </svg>
  );
}

/** Simplified pi glyph for favicons, compact navigation, activity and loading states. */
export function LogoGlyph({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`logo-glyph ${className || ""}`.trim()}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 7h16" />
      <path d="M8.2 7c-.6 4.4-1.8 7.9-4.2 10.5" />
      <path d="M15.2 7v6.1c0 2.2 1.1 3.3 2.8 3.3.9 0 1.7-.3 2.3-.8" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <div className="wordmark">
      <span className="wordmark-pi">Pi</span>
      <span className="wordmark-mobile">Mobile</span>
    </div>
  );
}
