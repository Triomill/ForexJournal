import { useId } from 'react';

function normalizeBrandKey(rawName = '') {
  const s = String(rawName || '').trim().toLowerCase();
  if (!s) return 'custom';

  if (s === 'mt5' || s === 'mt5_auto' || s.includes('metatrader')) return 'mt5';
  if (s === 'manual') return 'manual';
  if (s === 'prop_account' || s === 'prop') return 'prop_account';
  if (s === 'live_account' || s === 'live_broker' || s === 'real') return 'live_account';
  if (s === 'futures') return 'futures';
  if (s === 'cfd_forex' || s === 'cfd' || s === 'forex') return 'cfd_forex';

  if (s.includes('apex')) return 'apex';
  if (s.includes('topstep')) return 'topstep';
  if (s.includes('fundednext') || s.includes('funded next')) return 'fundednext';
  if (s.includes('5ers') || s.includes('the5ers')) return 'the5ers';
  if (s.includes('ftmo')) return 'ftmo';
  if (s.includes('fundingpips') || s.includes('funding pips')) return 'fundingpips';
  if (s.includes('goat')) return 'goat';
  if (s.includes('alpha')) return 'alpha';
  if (s.includes('maven')) return 'maven';
  if (s.includes('e8')) return 'e8';

  if (s.includes('exness')) return 'exness';
  if (s.includes('hfm') || s.includes('hotforex')) return 'hfm';
  if (s === 'fbs' || s.includes('fbs')) return 'fbs';
  if (s.includes('ic markets') || s === 'ic') return 'icmarkets';
  if (s.includes('pepperstone')) return 'pepperstone';
  if (s === 'xm' || s.startsWith('xm ')) return 'xm';
  if (s.includes('fxpro')) return 'fxpro';
  if (s.includes('roboforex')) return 'roboforex';
  if (s.includes('octafx') || s.includes('octa')) return 'octafx';
  if (s.includes('admiral') || s.includes('admarkets')) return 'admiral';
  if (s.includes('vantage')) return 'vantage';
  if (s.includes('fxtm')) return 'fxtm';

  if (s.includes('other') || s.includes('custom') || s.includes('skip')) return 'custom';
  return 'generic';
}

export default function BrandLogo({ name = '', size = 36, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const key = normalizeBrandKey(name);
  const commonStyle = {
    width: size,
    height: size,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };

  const renderSvg = () => {
    switch (key) {
      case 'mt5':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`mt5-ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0ea5e9" />
                <stop offset="50%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="10" fill="#0f172a" />
            <circle
              cx="20"
              cy="20"
              r="14"
              fill="none"
              stroke={`url(#mt5-ring-${uid})`}
              strokeWidth="3.5"
            />
            <path
              d="M20 7.5L29.5 11.5V19.5C29.5 25.4 25.4 30.2 20 32.2C14.6 30.2 10.5 25.4 10.5 19.5V11.5L20 7.5Z"
              fill="#111c33"
              stroke={`url(#mt5-ring-${uid})`}
              strokeWidth="1.6"
            />
            <text
              x="20"
              y="24.5"
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="14.5"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              5
            </text>
          </svg>
        );

      case 'manual':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`man-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="10" fill="#181f33" />
            <rect
              x="0.75"
              y="0.75"
              width="38.5"
              height="38.5"
              rx="9.25"
              fill="none"
              stroke="rgba(245,158,11,0.35)"
            />
            <path
              d="M11 29.5L12.6 23.8L25.4 11L29.5 15.1L16.7 27.9L11 29.5Z"
              fill={`url(#man-g-${uid})`}
            />
            <path d="M23.5 12.9L27.6 17" stroke="#181f33" strokeWidth="1.8" />
            <path d="M10.5 31.5H29.5" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );

      case 'prop_account':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#172036" />
            <path d="M20 8L31 14H9L20 8Z" fill="#e2e8f0" />
            <rect x="11" y="16" width="3" height="11" rx="0.8" fill="#cbd5e1" />
            <rect x="18.5" y="16" width="3" height="11" rx="0.8" fill="#cbd5e1" />
            <rect x="26" y="16" width="3" height="11" rx="0.8" fill="#cbd5e1" />
            <rect x="8.5" y="28.5" width="23" height="3" rx="1" fill="#94a3b8" />
          </svg>
        );

      case 'live_account':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#102521" />
            <rect x="7" y="14" width="26" height="15" rx="3" fill="#059669" />
            <rect x="9.5" y="11" width="21" height="3" rx="1.5" fill="#fbbf24" opacity="0.85" />
            <rect
              x="9.5"
              y="16.5"
              width="21"
              height="10"
              rx="1.5"
              fill="none"
              stroke="#a7f3d0"
              strokeWidth="1.2"
            />
            <circle cx="20" cy="21.5" r="3.4" fill="#064e3b" />
            <text
              x="20"
              y="23.6"
              textAnchor="middle"
              fill="#fde68a"
              fontSize="7"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              $
            </text>
          </svg>
        );

      case 'futures':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#231c10" />
            <ellipse cx="20" cy="18.5" rx="6.2" ry="10.2" fill="#f59e0b" />
            <path d="M16 14H24M15.2 18H24.8M15.8 22H24.2" stroke="#b45309" strokeWidth="1.3" />
            <path d="M20 9.5V27.5" stroke="#b45309" strokeWidth="1.2" />
            <path
              d="M12.5 21C12.5 27.5 16 31 20 31.5C17 28 16.2 24.5 15 20.5Z"
              fill="#10b981"
            />
            <path
              d="M27.5 21C27.5 27.5 24 31 20 31.5C23 28 23.8 24.5 25 20.5Z"
              fill="#059669"
            />
          </svg>
        );

      case 'cfd_forex':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#102033" />
            <path
              d="M11 14H27.5M24 10.5L28 14L24 17.5"
              stroke="#38bdf8"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M29 26H12.5M16 22.5L12 26L16 29.5"
              stroke="#10b981"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <text
              x="14.5"
              y="22.5"
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="8.5"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              $
            </text>
            <text
              x="25.5"
              y="22.5"
              textAnchor="middle"
              fill="#fde68a"
              fontSize="8.5"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              ¥
            </text>
          </svg>
        );

      case 'apex':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`apex-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#0044FF" />
                <stop offset="100%" stopColor="#001880" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="10" fill={`url(#apex-g-${uid})`} />
            <path
              d="M10.5 27.5L18.2 11.5H21.8L29.5 27.5H25.2L20 16.4L14.8 27.5H10.5Z"
              fill="#ffffff"
            />
            <path
              d="M14.5 23.8C16.2 21.6 18.2 21.6 20 23.5C21.8 25.4 23.8 25.4 25.5 23.2"
              fill="none"
              stroke="#7dd3fc"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        );

      case 'topstep':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0A0D" />
            <rect x="9.5" y="10.5" width="21" height="4.8" rx="1" fill="#ffffff" />
            <rect x="17.4" y="14" width="5.2" height="16" rx="1" fill="#ffffff" />
            <path d="M24 18.5H29.5V22H24Z" fill="#38bdf8" />
          </svg>
        );

      case 'fundednext':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#ffffff" />
            <path
              d="M8.5 12H19V15.5H12.2V18.6H17.8V22H12.2V28H8.5V12Z"
              fill="#0f172a"
            />
            <path
              d="M20.5 28V12H24L29 21.2V12H32.5V28H29L24 18.8V28H20.5Z"
              fill="#4f46e5"
            />
          </svg>
        );

      case 'the5ers':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#12151f" />
            <path
              d="M23.5 11H13.5L12.3 19.6H19.4C21.4 19.6 22.6 20.6 22.6 22.4C22.6 24.3 21.2 25.4 19.1 25.4C17.2 25.4 15.8 24.5 15.3 23.1L11.6 24.3C12.5 27.2 15.2 29 19.2 29C23.9 29 26.8 26.2 26.8 22.2C26.8 18.5 24.1 16.3 20.2 16.3H16.3L16.8 14.3H23.5V11Z"
              fill="#f59e0b"
            />
            <path d="M28.2 10.5L30.8 10.5L28.8 16.5H26.8L28.2 10.5Z" fill="#ffffff" />
          </svg>
        );

      case 'ftmo':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#14161D" />
            <path
              d="M20 7.5L30.5 18L20 28.5L9.5 18L20 7.5Z"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="M14.5 18L20 12.5L25.5 18L20 23.5L14.5 18Z" fill="#ffffff" />
            <path d="M14 29.5H26" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        );

      case 'fundingpips':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0B3B8C" />
            <path
              d="M13.5 29V11H22.2C26 11 28.5 13.3 28.5 16.8C28.5 20.3 26 22.6 22.2 22.6H17.5V29H13.5ZM17.5 19.2H21.6C23.4 19.2 24.5 18.3 24.5 16.8C24.5 15.3 23.4 14.4 21.6 14.4H17.5V19.2Z"
              fill="#ffffff"
            />
            <circle cx="26.5" cy="27" r="2.7" fill="#38bdf8" />
          </svg>
        );

      case 'goat':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0A0D" />
            <path
              d="M20 7L30 12.5V23.5L20 32L10 23.5V12.5L20 7Z"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
            />
            <text
              x="20"
              y="22.8"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="9.5"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              GFT
            </text>
          </svg>
        );

      case 'alpha':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`acg-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#ffffff" />
              </linearGradient>
            </defs>
            <rect width="40" height="40" rx="10" fill="#0A1128" />
            <path
              d="M20 9L30.5 29H25.8L20 17.5L14.2 29H9.5L20 9Z"
              fill={`url(#acg-g-${uid})`}
            />
            <path d="M16.5 25L20 20.5L23.5 25H16.5Z" fill="#38bdf8" />
          </svg>
        );

      case 'maven':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#ffffff" />
            <rect x="9.5" y="21" width="5" height="9.5" rx="1.5" fill="#FF6B00" />
            <rect x="17.5" y="15.5" width="5" height="15" rx="1.5" fill="#FF6B00" />
            <rect x="25.5" y="9.5" width="5" height="21" rx="1.5" fill="#FF6B00" />
          </svg>
        );

      case 'e8':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0A0D" />
            <rect
              x="14"
              y="8.5"
              width="12"
              height="10.5"
              rx="5.25"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.6"
            />
            <rect
              x="14"
              y="21"
              width="12"
              height="10.5"
              rx="5.25"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.6"
            />
            <path d="M16 14H24M16 26.2H24" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        );

      case 'exness':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <circle cx="20" cy="20" r="19" fill="#FFCF00" />
            <text
              x="20"
              y="25.5"
              textAnchor="middle"
              fill="#0A0A0D"
              fontSize="16"
              fontWeight="900"
              fontFamily="Inter, system-ui, sans-serif"
            >
              ex
            </text>
          </svg>
        );

      case 'hfm':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0A0D" />
            <text
              x="20"
              y="25.2"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="15.5"
              fontWeight="900"
              letterSpacing="-0.5"
              fontFamily="Inter, system-ui, sans-serif"
            >
              HF
            </text>
          </svg>
        );

      case 'fbs':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#00A859" />
            <text
              x="20"
              y="24.5"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="12.5"
              fontWeight="900"
              fontFamily="Inter, system-ui, sans-serif"
            >
              FBS
            </text>
          </svg>
        );

      case 'icmarkets':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#ffffff" />
            <path d="M8 27L13 13H16L11 27H8Z" fill="#10b981" />
            <path d="M13.5 27L18.5 13H21.5L16.5 27H13.5Z" fill="#10b981" />
            <text
              x="27.5"
              y="25"
              textAnchor="middle"
              fill="#0f172a"
              fontSize="12"
              fontWeight="900"
              fontFamily="Inter, system-ui, sans-serif"
            >
              IC
            </text>
          </svg>
        );

      case 'pepperstone':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0073FF" />
            <path
              d="M14 29V11H22.5C26 11 28.5 13.4 28.5 16.8C28.5 20.2 26 22.5 22.5 22.5H18V29H14ZM18 19H21.8C23.5 19 24.5 18.1 24.5 16.8C24.5 15.5 23.5 14.5 21.8 14.5H18V19Z"
              fill="#ffffff"
            />
          </svg>
        );

      case 'xm':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0A0D" />
            <text
              x="20"
              y="24"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="14.5"
              fontWeight="900"
              fontFamily="Inter, system-ui, sans-serif"
            >
              XM
            </text>
            <path
              d="M9 28.5C15 26 24 25.5 31 28.5"
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        );

      case 'fxpro':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#14161D" />
            <text
              x="20"
              y="28"
              textAnchor="middle"
              fill="#e11d48"
              fontSize="22"
              fontWeight="900"
              fontFamily="Georgia, serif"
            >
              F
            </text>
          </svg>
        );

      case 'roboforex':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#ffffff" />
            <rect
              x="9"
              y="9"
              width="22"
              height="22"
              rx="4"
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="2.6"
            />
            <text
              x="20"
              y="25.2"
              textAnchor="middle"
              fill="#1d4ed8"
              fontSize="15"
              fontWeight="900"
              fontFamily="Inter, system-ui, sans-serif"
            >
              R
            </text>
          </svg>
        );

      case 'octafx':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <defs>
              <linearGradient id={`octa-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
            </defs>
            <circle cx="20" cy="20" r="18" fill={`url(#octa-g-${uid})`} />
            <path
              d="M7 18C13 13 27 27 33 21"
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M9 24C15 19 25 14 31 15"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        );

      case 'admiral':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0048FF" />
            <text
              x="20"
              y="27"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="21"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              a
            </text>
          </svg>
        );

      case 'vantage':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0f172a" />
            <path d="M9.5 11.5L19.5 29.5L15.2 29.5L7.5 11.5H9.5Z" fill="#14b8a6" />
            <path d="M12.5 11.5L20 25L27.5 11.5H32.5L20 31.5L15.5 24L12.5 11.5Z" fill="#f97316" />
          </svg>
        );

      case 'fxtm':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <circle cx="20" cy="20" r="18.5" fill="#f97316" />
            <path
              d="M11 11L29 29M29 11L11 29"
              stroke="#0f172a"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="20" cy="20" r="4.5" fill="#ffffff" />
          </svg>
        );

      case 'custom':
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#1e293b" />
            <path
              d="M20 12V28M12 20H28"
              stroke="#94a3b8"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </svg>
        );

      case 'generic':
      default: {
        const initials = String(name || 'FX')
          .trim()
          .split(/\s+/)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase() || 'FX';
        return (
          <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#1e293b" />
            <text
              x="20"
              y="24.5"
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="13.5"
              fontWeight="800"
              fontFamily="Inter, system-ui, sans-serif"
            >
              {initials}
            </text>
          </svg>
        );
      }
    }
  };

  return (
    <span className={`brand-logo-tile ${className}`.trim()} style={commonStyle}>
      {renderSvg()}
    </span>
  );
}
