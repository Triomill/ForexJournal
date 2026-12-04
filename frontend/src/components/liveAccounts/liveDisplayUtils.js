import { formatMoney } from '../analytics/chartUtils.js';
import { formatCurrencyAmount } from '../../utils/formatters.js';

export const HEALTH_PILLS = {
  HEALTHY: { label: 'HEALTHY', dot: '#10b981', cls: 'badge-profit' },
  CAUTION: { label: 'CAUTION', dot: '#f59e0b', cls: 'badge-warning' },
  AT_LIMIT: { label: 'AT LIMIT', dot: '#ef4444', cls: 'badge-loss' },
  COOL_OFF: { label: 'COOL-OFF', dot: '#ef4444', cls: 'badge-danger' },
};

/**
 * Formats a currency figure while honoring Privacy Mode masking.
 */
export function displayMoney(val, currency, privacyMode, opts) {
  if (privacyMode) return '••••••';
  if (val === null || val === undefined) return '—';
  return opts?.compact
    ? formatMoney(val, currency, opts)
    : formatCurrencyAmount(val, currency);
}

/**
 * Formats a percentage with optional explicit + sign.
 */
export function formatSignedPct(val, suffix = '%') {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return `0${suffix}`;
  return `${num > 0 ? '+' : ''}${num}${suffix}`;
}

/**
 * Clamps a numeric value to [0, 100].
 */
export function clampPercent(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}
