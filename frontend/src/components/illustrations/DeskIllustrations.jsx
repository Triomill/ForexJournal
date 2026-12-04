import { useId } from 'react';

/**
 * Brand Emblem (crisp vector mark for shell, auth, and landing).
 */
export function MeridianEmblem({ size = 28, className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#142038" />
          <stop offset="100%" stopColor="#2458D3" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9.5" fill={`url(#${uid}-bg)`} />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="8.75"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="1.5"
      />
      <path
        d="M8.5 23.5 L14.5 16.5 L19.5 20.5 L27.5 11.5"
        stroke="#FAF8F3"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="27.5" cy="11.5" r="2.8" fill="#22C58B" />
      <path d="M8.5 27 H27.5" stroke="#F08A4B" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 24-Hour Global FX Session Overlap Diagram (Tokyo / London / NY / Overlap).
 */
export function SessionClockDiagram({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 560 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="24-hour Forex trading sessions and overlap windows"
    >
      <rect x="0.5" y="0.5" width="559" height="155" rx="10" fill="var(--bg-surface)" stroke="var(--border-hairline)" />

      {/* Vertical Hour Ticks */}
      <g stroke="var(--grid-line)" strokeWidth="1">
        <line x1="140" y1="18" x2="140" y2="128" />
        <line x1="250" y1="18" x2="250" y2="128" />
        <line x1="360" y1="18" x2="360" y2="128" />
        <line x1="470" y1="18" x2="470" y2="128" />
      </g>

      {/* Peak Overlap Highlight Band (13:00 - 17:00 UTC) */}
      <rect x="305" y="18" width="90" height="108" rx="6" fill="var(--mod-prop-soft)" stroke="var(--mod-prop-border)" strokeDasharray="3 3" />

      {/* Session Bars */}
      <text x="18" y="42" fill="var(--text-secondary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">ASIA</text>
      <rect x="84" y="29" width="142" height="18" rx="4" fill="var(--mod-lab-soft)" stroke="var(--mod-lab-border)" />

      <text x="18" y="74" fill="var(--text-secondary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">LONDON</text>
      <rect x="210" y="61" width="185" height="18" rx="4" fill="var(--accent-primary-soft)" stroke="var(--accent-primary-border)" />

      <text x="18" y="106" fill="var(--text-secondary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">NEW YORK</text>
      <rect x="305" y="93" width="198" height="18" rx="4" fill="var(--signal-profit-soft)" stroke="var(--signal-profit-border)" />

      {/* Time Footer Labels */}
      <g fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
        <text x="84" y="142">00:00 UTC</text>
        <text x="210" y="142">08:00 LDN</text>
        <text x="305" y="142" fill="var(--mod-prop)">13:00 OVERLAP</text>
        <text x="454" y="142">21:00 NY</text>
      </g>
    </svg>
  );
}
