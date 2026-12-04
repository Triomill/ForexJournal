import { useId } from 'react';
import { findSymbolMeta } from '../config/symbolsCatalog.js';

function renderCurrencyToken(code, cx, cy, r, uid) {
  const clipId = `sym-clip-${code}-${uid}-${Math.round(cx)}-${Math.round(cy)}`;

  switch (code) {
    case 'USD':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <clipPath id={clipId}>
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#ffffff" />
            {[-0.85, -0.45, -0.05, 0.35, 0.75].map((offset, idx) => (
              <rect
                key={idx}
                x={cx - r}
                y={cy + offset * r}
                width={r * 2}
                height={r * 0.22}
                fill="#dc2626"
              />
            ))}
            <rect x={cx - r} y={cy - r} width={r * 1.1} height={r * 1.1} fill="#1d4ed8" />
            <circle cx={cx - r * 0.6} cy={cy - r * 0.55} r={r * 0.1} fill="#ffffff" />
            <circle cx={cx - r * 0.25} cy={cy - r * 0.55} r={r * 0.1} fill="#ffffff" />
            <circle cx={cx - r * 0.42} cy={cy - r * 0.25} r={r * 0.1} fill="#ffffff" />
          </g>
        </g>
      );

    case 'EUR':
      return (
        <g key={`${code}-${cx}`}>
          <circle cx={cx} cy={cy} r={r} fill="#003399" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const sx = cx + Math.cos(rad) * r * 0.62;
            const sy = cy + Math.sin(rad) * r * 0.62;
            return <circle key={deg} cx={sx} cy={sy} r={r * 0.11} fill="#FFCC00" />;
          })}
        </g>
      );

    case 'GBP':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <clipPath id={clipId}>
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#012169" />
            <path
              d={`M${cx - r} ${cy - r}L${cx + r} ${cy + r}M${cx + r} ${cy - r}L${cx - r} ${cy + r}`}
              stroke="#ffffff"
              strokeWidth={r * 0.36}
            />
            <path
              d={`M${cx - r} ${cy - r}L${cx + r} ${cy + r}M${cx + r} ${cy - r}L${cx - r} ${cy + r}`}
              stroke="#C8102E"
              strokeWidth={r * 0.16}
            />
            <path
              d={`M${cx} ${cy - r}V${cy + r}M${cx - r} ${cy}H${cx + r}`}
              stroke="#ffffff"
              strokeWidth={r * 0.52}
            />
            <path
              d={`M${cx} ${cy - r}V${cy + r}M${cx - r} ${cy}H${cx + r}`}
              stroke="#C8102E"
              strokeWidth={r * 0.3}
            />
          </g>
        </g>
      );

    case 'JPY':
      return (
        <g key={`${code}-${cx}`}>
          <circle cx={cx} cy={cy} r={r} fill="#ffffff" />
          <circle cx={cx} cy={cy} r={r * 0.48} fill="#BC002D" />
        </g>
      );

    case 'CHF':
      return (
        <g key={`${code}-${cx}`}>
          <circle cx={cx} cy={cy} r={r} fill="#D52B1E" />
          <rect x={cx - r * 0.16} y={cy - r * 0.55} width={r * 0.32} height={r * 1.1} fill="#ffffff" />
          <rect x={cx - r * 0.55} y={cy - r * 0.16} width={r * 1.1} height={r * 0.32} fill="#ffffff" />
        </g>
      );

    case 'AUD':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <clipPath id={clipId}>
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#00008B" />
            <rect x={cx - r} y={cy - r} width={r * 1.05} height={r * 1.05} fill="#012169" />
            <path
              d={`M${cx - r * 0.48} ${cy - r}V${cy + r * 0.05}M${cx - r} ${cy - r * 0.48}H${cx + r * 0.05}`}
              stroke="#ffffff"
              strokeWidth={r * 0.28}
            />
            <path
              d={`M${cx - r * 0.48} ${cy - r}V${cy + r * 0.05}M${cx - r} ${cy - r * 0.48}H${cx + r * 0.05}`}
              stroke="#C8102E"
              strokeWidth={r * 0.15}
            />
            <circle cx={cx + r * 0.45} cy={cy - r * 0.32} r={r * 0.11} fill="#ffffff" />
            <circle cx={cx + r * 0.52} cy={cy + r * 0.28} r={r * 0.13} fill="#ffffff" />
            <circle cx={cx - r * 0.42} cy={cy + r * 0.45} r={r * 0.15} fill="#ffffff" />
          </g>
        </g>
      );

    case 'NZD':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <clipPath id={clipId}>
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#00247D" />
            <path
              d={`M${cx - r * 0.48} ${cy - r}V${cy}M${cx - r} ${cy - r * 0.48}H${cx}`}
              stroke="#ffffff"
              strokeWidth={r * 0.26}
            />
            <path
              d={`M${cx - r * 0.48} ${cy - r}V${cy}M${cx - r} ${cy - r * 0.48}H${cx}`}
              stroke="#CC142B"
              strokeWidth={r * 0.14}
            />
            <circle cx={cx + r * 0.45} cy={cy - r * 0.3} r={r * 0.12} fill="#CC142B" stroke="#ffffff" strokeWidth={r * 0.06} />
            <circle cx={cx + r * 0.45} cy={cy + r * 0.42} r={r * 0.12} fill="#CC142B" stroke="#ffffff" strokeWidth={r * 0.06} />
          </g>
        </g>
      );

    case 'CAD':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <clipPath id={clipId}>
              <circle cx={cx} cy={cy} r={r} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill="#ffffff" />
            <rect x={cx - r} y={cy - r} width={r * 0.55} height={r * 2} fill="#FF0000" />
            <rect x={cx + r * 0.45} y={cy - r} width={r * 0.55} height={r * 2} fill="#FF0000" />
            <path
              d={`M${cx} ${cy - r * 0.42}L${cx + r * 0.16} ${cy - r * 0.12}L${cx + r * 0.38} ${cy - r * 0.16}L${cx + r * 0.24} ${cy + r * 0.14}L${cx + r * 0.08} ${cy + r * 0.16}V${cy + r * 0.4}H${cx - r * 0.08}V${cy + r * 0.16}L${cx - r * 0.24} ${cy + r * 0.14}L${cx - r * 0.38} ${cy - r * 0.16}L${cx - r * 0.16} ${cy - r * 0.12}Z`}
              fill="#FF0000"
            />
          </g>
        </g>
      );

    case 'XAU':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <linearGradient id={`au-grad-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <circle cx={cx} cy={cy} r={r} fill={`url(#au-grad-${uid})`} stroke="#92400e" strokeWidth={r * 0.1} />
          <text
            x={cx}
            y={cy + r * 0.34}
            textAnchor="middle"
            fill="#451a03"
            fontSize={r * 0.92}
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            Au
          </text>
        </g>
      );

    case 'XAG':
      return (
        <g key={`${code}-${cx}`}>
          <defs>
            <linearGradient id={`ag-grad-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#64748b" />
            </linearGradient>
          </defs>
          <circle cx={cx} cy={cy} r={r} fill={`url(#ag-grad-${uid})`} stroke="#475569" strokeWidth={r * 0.1} />
          <text
            x={cx}
            y={cy + r * 0.34}
            textAnchor="middle"
            fill="#0f172a"
            fontSize={r * 0.92}
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            Ag
          </text>
        </g>
      );

    default:
      return (
        <g key={`${code}-${cx}`}>
          <circle cx={cx} cy={cy} r={r} fill="#334155" />
          <text
            x={cx}
            y={cy + r * 0.3}
            textAnchor="middle"
            fill="#f8fafc"
            fontSize={r * 0.72}
            fontWeight="800"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {String(code).slice(0, 3)}
          </text>
        </g>
      );
  }
}

function renderSingleInstrument(code, size, uid) {
  switch (code) {
    // ================= INDICES & FUTURES =================
    case 'NAS100':
    case 'US30':
    case 'SPX500': {
      const badgeBg = code === 'NAS100' ? '#0284c7' : code === 'US30' ? '#1e3a8a' : '#b91c1c';
      const label = code === 'NAS100' ? '100' : code === 'US30' ? '30' : '500';
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <defs>
            <clipPath id={`us-idx-${code}-${uid}`}>
              <circle cx="16" cy="16" r="15" />
            </clipPath>
          </defs>
          <g clipPath={`url(#us-idx-${code}-${uid})`}>
            <circle cx="16" cy="16" r="15" fill={badgeBg} />
            <rect x="0" y="0" width="32" height="9" fill="#1d4ed8" opacity="0.55" />
            <rect x="0" y="23" width="32" height="4.5" fill="#dc2626" opacity="0.7" />
          </g>
          <circle cx="16" cy="16" r="14.5" fill="none" stroke="rgba(255,255,255,0.2)" />
          <text
            x="16"
            y="20"
            textAnchor="middle"
            fill="#ffffff"
            fontSize={label.length === 3 ? '10.5' : '12'}
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {label}
          </text>
        </svg>
      );
    }

    case 'NQ':
    case 'ES':
    case 'YM':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <defs>
            <linearGradient id={`fut-${code}-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4f46e5" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="15" fill={`url(#fut-${code}-${uid})`} stroke="#818cf8" strokeWidth="1.2" />
          <text
            x="16"
            y="20"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="11.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {code}
          </text>
        </svg>
      );

    case 'GER40':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <defs>
            <clipPath id={`ger-clip-${uid}`}>
              <circle cx="16" cy="16" r="15" />
            </clipPath>
          </defs>
          <g clipPath={`url(#ger-clip-${uid})`}>
            <rect x="0" y="0" width="32" height="10.7" fill="#111827" />
            <rect x="0" y="10.7" width="32" height="10.7" fill="#dc2626" />
            <rect x="0" y="21.4" width="32" height="10.6" fill="#eab308" />
          </g>
          <circle cx="16" cy="16" r="9.2" fill="rgba(15, 23, 42, 0.84)" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            40
          </text>
        </svg>
      );

    case 'UK100':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          {renderCurrencyToken('GBP', 16, 16, 15, uid)}
          <circle cx="16" cy="16" r="9.2" fill="rgba(15, 23, 42, 0.85)" />
          <text
            x="16"
            y="19.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="8.8"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            100
          </text>
        </svg>
      );

    case 'JP225':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#ffffff" />
          <circle cx="16" cy="16" r="9.5" fill="#BC002D" />
          <text
            x="16"
            y="19.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="8.2"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            225
          </text>
        </svg>
      );

    case 'DXY':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#059669" />
          <circle cx="16" cy="16" r="11" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
          <ellipse cx="16" cy="16" rx="5.5" ry="11" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
          <text
            x="16"
            y="21"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            $
          </text>
        </svg>
      );

    case 'USOIL':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#1e293b" />
          <path
            d="M16 6.5C16 6.5 22.5 14 22.5 18.8C22.5 22.6 19.6 25.5 16 25.5C12.4 25.5 9.5 22.6 9.5 18.8C9.5 14 16 6.5 16 6.5Z"
            fill="#020617"
            stroke="#38bdf8"
            strokeWidth="1.6"
          />
          <path
            d="M13.5 19C13.5 20.8 14.8 22.2 16.5 22.4"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    // ================= CRYPTO =================
    case 'BTC':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#F7931A" />
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="17"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            ₿
          </text>
        </svg>
      );

    case 'ETH':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#627EEA" />
          <path d="M16 5.8L22 15.8L16 19.3L10 15.8Z" fill="#ffffff" />
          <path d="M16 20.8L22 17.2L16 26.2L10 17.2Z" fill="#dbeafe" />
        </svg>
      );

    case 'SOL':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <path d="M8.5 11.2H21.8L23.6 8.8H10.3Z" fill="#00FFA3" />
          <path d="M8.4 17.2H21.7L23.6 14.8H10.3Z" fill="#38bdf8" />
          <path d="M8.5 23.2H21.8L23.6 20.8H10.3Z" fill="#DC1FFF" />
        </svg>
      );

    case 'XRP':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0A0A0D" stroke="#334155" strokeWidth="1" />
          <path
            d="M8.8 10L16 15L23.2 10M8.8 22L16 17L23.2 22"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'BNB':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#F3BA2F" />
          <path
            d="M16 8.2L23.8 16L16 23.8L8.2 16Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
          />
          <circle cx="16" cy="16" r="2.5" fill="#ffffff" />
        </svg>
      );

    case 'DOGE':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#C2A633" />
          <text
            x="16"
            y="21.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="16"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            Ð
          </text>
        </svg>
      );

    case 'ADA':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0033AD" />
          <circle cx="16" cy="16" r="2.2" fill="#ffffff" />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={16 + Math.cos(rad) * 6.5}
                cy={16 + Math.sin(rad) * 6.5}
                r="1.5"
                fill="#ffffff"
              />
            );
          })}
          {[30, 90, 150, 210, 270, 330].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={16 + Math.cos(rad) * 10.2}
                cy={16 + Math.sin(rad) * 10.2}
                r="1.05"
                fill="#93c5fd"
              />
            );
          })}
        </svg>
      );

    case 'AVAX':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#E84142" />
          <path d="M16 7.5L23.5 22.5H19.4L16 15.2L12.6 22.5H8.5Z" fill="#ffffff" />
          <path d="M18.5 22.5L21 17.8L23.8 22.5Z" fill="#fecaca" />
        </svg>
      );

    case 'LINK':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#2A5ADA" />
          <polygon
            points="16,7.5 23.5,11.8 23.5,20.2 16,24.5 8.5,20.2 8.5,11.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'SUI':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#4DA2FF" />
          <path
            d="M16 6.8C16 6.8 22 14 22 18.6C22 22.1 19.3 25 16 25C12.7 25 10 22.1 10 18.6C10 14 16 6.8 16 6.8Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
          />
          <path d="M11.5 18.5C13.5 16.5 18.5 20.5 20.5 18.5" fill="none" stroke="#ffffff" strokeWidth="1.8" />
        </svg>
      );

    case 'TON':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0098EA" />
          <path
            d="M10 10.5H22L16 23.5Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <line x1="16" y1="10.5" x2="16" y2="23.5" stroke="#ffffff" strokeWidth="2" />
        </svg>
      );

    case 'LTC':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#345D9D" />
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="17"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            Ł
          </text>
        </svg>
      );

    // ================= STOCKS =================
    case 'NVDA':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#76B900" />
          <path
            d="M8.5 16C11.5 10.8 18.5 9.8 23.5 15.5C20.5 21 13.5 21.8 10 17C12.5 13.5 17 13.2 19.5 15.8C17.8 18 14.8 18.2 13 16.4"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'AAPL':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#1e293b" stroke="#475569" strokeWidth="1" />
          <path
            d="M18.2 7.5C17 7.6 15.6 8.5 15.3 9.9C16.6 10 18 9 18.2 7.5ZM21.8 18.6C21.2 17.5 21.3 15.6 22.8 14.5C21.8 13.2 20.2 12.6 18.8 12.6C17.4 12.6 16.7 13.3 15.8 13.3C14.8 13.3 14 12.6 12.8 12.6C10.9 12.6 9 14.2 9 17.3C9 20.6 11.1 24.5 13 24.5C14 24.5 14.6 23.8 15.8 23.8C17 23.8 17.5 24.5 18.6 24.5C20.2 24.5 21.6 22 22.3 19.9C22 19.5 21.9 19 21.8 18.6Z"
            fill="#e2e8f0"
          />
        </svg>
      );

    case 'TSLA':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#E31937" />
          <path
            d="M8.5 11C12.5 9.6 19.5 9.6 23.5 11L22.6 12.8C19.8 11.9 18 11.8 17.2 12.2L16 24.5L14.8 12.2C14 11.8 12.2 11.9 9.4 12.8Z"
            fill="#ffffff"
          />
        </svg>
      );

    case 'MSFT':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <rect x="8.5" y="8.5" width="6.8" height="6.8" rx="1" fill="#F25022" />
          <rect x="16.7" y="8.5" width="6.8" height="6.8" rx="1" fill="#7FBA00" />
          <rect x="8.5" y="16.7" width="6.8" height="6.8" rx="1" fill="#00A4EF" />
          <rect x="16.7" y="16.7" width="6.8" height="6.8" rx="1" fill="#FFB900" />
        </svg>
      );

    case 'AMZN':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#131921" />
          <text
            x="16"
            y="18.2"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            a
          </text>
          <path
            d="M9.5 21.5C13.5 24 18.8 24 22.8 21.2"
            fill="none"
            stroke="#FF9900"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M21 20.5L23.4 21L22.5 23.2" fill="none" stroke="#FF9900" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'META':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0668E1" />
          <path
            d="M8.5 18.5C8.5 14 11 11.5 13 11.5C15 11.5 16.5 15.5 18 18.5C19.2 20.8 21.5 21.2 22.8 19.5C24 17.8 23.8 14 21.5 12C19.5 10.5 17.5 13.5 16 16C14.5 18.5 12.2 21.5 10 20.5C9 20 8.5 19.3 8.5 18.5Z"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'GOOGL':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#ffffff" />
          <path d="M24.2 16.2C24.2 15.6 24.1 15 24 14.5H16V17.8H20.6C20.4 18.9 19.8 19.8 18.9 20.4V22.6H21.6C23.2 21.1 24.2 18.9 24.2 16.2Z" fill="#4285F4" />
          <path d="M16 24.5C18.3 24.5 20.2 23.7 21.6 22.6L18.9 20.4C18.1 20.9 17.2 21.2 16 21.2C13.8 21.2 11.9 19.7 11.2 17.7H8.4V19.9C9.8 22.7 12.7 24.5 16 24.5Z" fill="#34A853" />
          <path d="M11.2 17.7C11 17.2 10.9 16.6 10.9 16C10.9 15.4 11 14.8 11.2 14.3V12.1H8.4C7.8 13.3 7.5 14.6 7.5 16C7.5 17.4 7.8 18.7 8.4 19.9L11.2 17.7Z" fill="#FBBC05" />
          <path d="M16 10.8C17.3 10.8 18.4 11.2 19.3 12.1L21.7 9.7C20.2 8.3 18.3 7.5 16 7.5C12.7 7.5 9.8 9.3 8.4 12.1L11.2 14.3C11.9 12.3 13.8 10.8 16 10.8Z" fill="#EA4335" />
        </svg>
      );

    case 'AMD':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <path d="M9.5 9.5H22.5V22.5L18.5 18.5V13.5H13.5Z" fill="#10b981" />
          <path d="M9.5 15.2L13.2 18.9V22.5H16.8L20.5 22.5H9.5Z" fill="#ffffff" />
        </svg>
      );

    case 'NFLX':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0A0A0D" />
          <rect x="10" y="7.5" width="3.5" height="17" fill="#B91C1C" />
          <rect x="18.5" y="7.5" width="3.5" height="17" fill="#B91C1C" />
          <polygon points="10,7.5 13.5,7.5 22,24.5 18.5,24.5" fill="#E50914" />
        </svg>
      );

    case 'COIN':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0052FF" />
          <path
            d="M21 12.5A6.2 6.2 0 1 0 21 19.5"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'SPY':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#15803d" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            SPY
          </text>
        </svg>
      );

    case 'QQQ':
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#0369a1" />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            QQQ
          </text>
        </svg>
      );

    default: {
      const label = String(code || '?').slice(0, 4).toUpperCase();
      let hash = 0;
      for (let i = 0; i < label.length; i += 1) {
        hash = (hash * 31 + label.charCodeAt(i)) % 360;
      }
      return (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill={`hsl(${hash}, 58%, 38%)`} />
          <text
            x="16"
            y="19.5"
            textAnchor="middle"
            fill="#ffffff"
            fontSize={label.length >= 4 ? '8.5' : '10'}
            fontWeight="800"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {label}
          </text>
        </svg>
      );
    }
  }
}

export default function SymbolIcon({ symbol = '', size = 26, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const meta = findSymbolMeta(symbol);

  if (!meta) {
    return (
      <span
        className={`symbol-icon-wrap ${className}`.trim()}
        style={{
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          <circle cx="16" cy="16" r="14" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
          <text x="16" y="20" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700">
            ?
          </text>
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`symbol-icon-wrap ${className}`.trim()}
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {meta.base && meta.quote ? (
        <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
          {renderCurrencyToken(meta.quote, 20.5, 20.5, 9.5, uid)}
          <circle cx="11.5" cy="11.5" r="11" fill="#0f172a" />
          {renderCurrencyToken(meta.base, 11.5, 11.5, 9.5, uid)}
        </svg>
      ) : (
        renderSingleInstrument(meta.single || meta.symbol, size, uid)
      )}
    </span>
  );
}
