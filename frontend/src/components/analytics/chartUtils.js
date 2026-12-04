import { formatCurrencyAmount } from '../../utils/formatters.js';

export const CHART_PALETTE = [
  '#38bdf8', // sky
  '#10b981', // emerald
  '#a855f7', // violet
  '#f59e0b', // amber
  '#ec4899', // pink
  '#6366f1', // indigo
  '#14b8a6', // teal
  '#f97316', // orange
];

export function formatR(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0.0R';
  if (num > 0) return `+${num.toFixed(2).replace(/(\.\d)0$/, '$1')}R`;
  if (num < 0) return `-${Math.abs(num).toFixed(2).replace(/(\.\d)0$/, '$1')}R`;
  return '0.0R';
}

export function formatMoney(val, currency = 'USD', { signed = false } = {}) {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  if (!Number.isFinite(num)) return '—';
  if (signed && num > 0) {
    return `+${formatCurrencyAmount(num, currency)}`;
  }
  return formatCurrencyAmount(num, currency);
}

export function formatCompactAxisMoney(val, currency = 'USD', span = null) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const sym = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'JPY' ? '¥' : '$';

  // When range span is provided and tight (< 10,000), format exact amounts to avoid duplicate rounded ticks
  if (span !== null && Number.isFinite(span)) {
    if (span < 25) {
      return `${sign}${sym}${abs.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (span < 10_000) {
      return `${sign}${sym}${Math.round(abs).toLocaleString()}`;
    }
  }

  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${sym}${(abs / 1_000).toFixed(1)}k`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(2).replace(/\.00$/, '')}k`;
  return `${sign}${sym}${Math.round(abs).toLocaleString()}`;
}

export function formatProfitFactor(pf, status, count) {
  if (!count || count === 0) return '—';
  if (status === 'NO_LOSSES' && (pf === null || pf === undefined)) return '∞';
  if (pf === null || pf === undefined) return '—';
  return Number(pf).toFixed(2);
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Builds smooth Catmull-Rom cubic bezier SVG path through points.
 */
export function buildSmoothPath(coords = []) {
  if (!coords || coords.length === 0) return '';
  if (coords.length === 1) return `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)}`;
  if (coords.length === 2) {
    return `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)} L${coords[1].x.toFixed(2)},${coords[1].y.toFixed(2)}`;
  }

  let d = `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i - 1] || coords[i];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return d;
}

export function computeRecoveryFactor(overview = {}) {
  const closedCount = Number(overview.totalClosedTrades ?? 0);
  if (closedCount === 0) return { value: null, status: 'INSUFFICIENT_DATA', label: '—' };

  if (overview.currencyConflict) {
    const totalR = Number(overview.totalR ?? 0);
    return {
      value: totalR,
      status: 'R_SCOPED',
      label: formatR(totalR),
    };
  }

  const net = Number(overview.netProfitLoss ?? 0);
  const dd = Number(overview.maxDrawdownAmount ?? 0);
  if (dd <= 0) {
    if (net > 0) return { value: null, status: 'NO_DRAWDOWN', label: '∞' };
    return { value: 0, status: 'ZERO', label: '0.00' };
  }
  const rf = net / dd;
  return {
    value: rf,
    status: 'OK',
    label: rf.toFixed(2),
  };
}

/**
 * Computes normalized 0–100 scores across the 6 Trader Edge Score dimensions:
 * Win Rate, Profit Factor, Avg Win/Loss, Drawdown, Recovery, Discipline.
 */
export function computeEdgeRadarAxes(hubData) {
  const overview = hubData?.overview || {};
  const psych = hubData?.disciplineAndPsychology || {};
  const closedCount = Number(overview.totalClosedTrades ?? 0);

  const winRate = Number(overview.winRate ?? 0);
  const pf = overview.profitFactor !== null && overview.profitFactor !== undefined ? Number(overview.profitFactor) : null;
  const pfStatus = overview.profitFactorStatus;
  const expectancyR = Number(overview.expectancyR ?? 0);
  const compliance = Number(psych.ruleAdherence?.ruleComplianceRate ?? 100);
  const maxDdPct = Number(overview.maxDrawdownPercent ?? 0);
  const avgWin = Number(overview.avgWin ?? 0);
  const avgLoss = Number(overview.avgLoss ?? 0);
  const payoffRatio = avgLoss > 0 ? avgWin / avgLoss : avgWin > 0 ? 3.5 : 0;
  const rf = computeRecoveryFactor(overview);

  if (closedCount === 0) {
    return {
      compositeScore: 0,
      tierLabel: 'No Data',
      axes: [
        { key: 'winRate', axis: 'Win Rate', label: 'Win Rate', score: 0, fullMark: 100, benchmark: 75, displayValue: '—', targetText: '≥ 55%' },
        { key: 'profitFactor', axis: 'Profit Factor', label: 'Profit Factor', score: 0, fullMark: 100, benchmark: 72, displayValue: '—', targetText: '≥ 2.00' },
        { key: 'avgWinLoss', axis: 'Avg Win/Loss', label: 'Avg Win/Loss', score: 0, fullMark: 100, benchmark: 70, displayValue: '—', targetText: '≥ 2.0:1' },
        { key: 'drawdown', axis: 'Drawdown', label: 'Drawdown', score: 0, fullMark: 100, benchmark: 80, displayValue: '—', targetText: '< 5% DD' },
        { key: 'recovery', axis: 'Recovery', label: 'Recovery', score: 0, fullMark: 100, benchmark: 70, displayValue: '—', targetText: '≥ 3.0x' },
        { key: 'discipline', axis: 'Discipline', label: 'Discipline', score: 0, fullMark: 100, benchmark: 85, displayValue: '—', targetText: '≥ 85%' },
      ],
    };
  }

  // 1. Win Rate: 65% WR = 100
  const winRateScore = Math.round(clamp((winRate / 65) * 100, 0, 100));

  // 2. Profit Factor: 3.0 PF = 100 (NO_LOSSES = 100)
  const pfScore =
    pfStatus === 'NO_LOSSES'
      ? 100
      : pf !== null
        ? Math.round(clamp((pf / 3.0) * 100, 0, 100))
        : 0;

  // 3. Avg Win/Loss (Payoff Ratio): 3.0:1 = 100
  const expScore =
    expectancyR >= 0
      ? Math.round(clamp(35 + expectancyR * 65, 35, 100))
      : Math.round(clamp(35 + expectancyR * 70, 0, 35));
  const payoffScore = overview.currencyConflict
    ? Math.round(clamp(expScore, 0, 100))
    : Math.round(clamp((payoffRatio / 3.0) * 100, 0, 100));

  // 4. Drawdown Control: 0% DD = 100, 20%+ DD = 0
  const drawdownScore = overview.currencyConflict
    ? 65
    : Math.round(clamp(100 - maxDdPct * 5, 0, 100));

  // 5. Recovery Factor: Net P&L / Max DD (4.0x = 100, NO_DRAWDOWN = 100)
  const recoveryScore = overview.currencyConflict
    ? expScore
    : rf.status === 'NO_DRAWDOWN'
      ? 100
      : Math.round(clamp(((rf.value ?? 0) / 4.0) * 100, 0, 100));

  // 6. Rule Discipline: direct % compliance
  const disciplineScore = Math.round(clamp(compliance, 0, 100));

  const axes = [
    {
      key: 'winRate',
      axis: 'Win Rate',
      label: 'Win Rate',
      score: winRateScore,
      fullMark: 100,
      benchmark: 75,
      displayValue: `${winRate.toFixed(1)}%`,
      targetText: '55%+ target',
    },
    {
      key: 'profitFactor',
      axis: 'Profit Factor',
      label: 'Profit Factor',
      score: pfScore,
      fullMark: 100,
      benchmark: 72,
      displayValue: formatProfitFactor(pf, pfStatus, closedCount),
      targetText: '2.00+ target',
    },
    {
      key: 'avgWinLoss',
      axis: 'Avg Win/Loss',
      label: 'Avg Win/Loss',
      score: payoffScore,
      fullMark: 100,
      benchmark: 70,
      displayValue: overview.currencyConflict ? 'Multi-CCY' : `${payoffRatio.toFixed(2)}:1`,
      targetText: '2.0:1+ target',
    },
    {
      key: 'drawdown',
      axis: 'Drawdown',
      label: 'Drawdown',
      score: drawdownScore,
      fullMark: 100,
      benchmark: 80,
      displayValue: overview.currencyConflict ? 'R-Scoped' : `${maxDdPct.toFixed(2)}% DD`,
      targetText: '< 5% max DD',
    },
    {
      key: 'recovery',
      axis: 'Recovery',
      label: 'Recovery',
      score: recoveryScore,
      fullMark: 100,
      benchmark: 70,
      displayValue: rf.label,
      targetText: '3.0x+ Recovery',
    },
    {
      key: 'discipline',
      axis: 'Discipline',
      label: 'Discipline',
      score: disciplineScore,
      fullMark: 100,
      benchmark: 85,
      displayValue: `${compliance.toFixed(1)}%`,
      targetText: '85%+ target',
    },
  ];

  const compositeScore = Math.round(axes.reduce((acc, a) => acc + a.score, 0) / axes.length);
  const tierLabel =
    compositeScore >= 85
      ? 'Institutional Edge'
      : compositeScore >= 70
        ? 'Strong Edge'
        : compositeScore >= 50
          ? 'Developing Edge'
          : 'Needs Calibration';

  return { compositeScore, tierLabel, axes };
}

/**
 * Builds a Fritsch-Carlson monotonic cubic spline SVG path (monotoneX).
 * Guarantees x(t) increases strictly with path arc length so binary search
 * via path.getPointAtLength() converges cleanly without overshoot.
 */
export function buildMonotonePath(coords = []) {
  const n = coords?.length || 0;
  if (n === 0) return '';
  if (n === 1) return `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)}`;
  if (n === 2) {
    return `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)} L${coords[1].x.toFixed(2)},${coords[1].y.toFixed(2)}`;
  }

  const deltas = new Array(n - 1).fill(0);
  for (let i = 0; i < n - 1; i += 1) {
    const dx = coords[i + 1].x - coords[i].x;
    deltas[i] = dx > 0 ? (coords[i + 1].y - coords[i].y) / dx : 0;
  }

  const tangents = new Array(n).fill(0);
  tangents[0] = deltas[0];
  tangents[n - 1] = deltas[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (deltas[i - 1] * deltas[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (deltas[i - 1] + deltas[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    const d = deltas[i];
    if (d === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / d;
      const b = tangents[i + 1] / d;
      const hyp = Math.hypot(a, b);
      if (hyp > 3) {
        const tau = 3 / hyp;
        tangents[i] = tau * a * d;
        tangents[i + 1] = tau * b * d;
      }
    }
  }

  let path = `M${coords[0].x.toFixed(2)},${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const dx3 = (p2.x - p1.x) / 3;
    const cp1x = p1.x + dx3;
    const cp1y = p1.y + tangents[i] * dx3;
    const cp2x = p2.x - dx3;
    const cp2y = p2.y - tangents[i + 1] * dx3;
    path += ` C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
  }
  return path;
}

/**
 * Computes evenly spaced human-readable Y-axis ticks & padded domain.
 */
export function computeNiceNumericScale(values = [], { desiredTicks = 5 } = {}) {
  const finite = values.map(Number).filter(Number.isFinite);
  if (finite.length === 0) {
    return { min: 0, max: 100, span: 100, ticks: [0, 25, 50, 75, 100] };
  }

  let rawMin = Math.min(...finite);
  let rawMax = Math.max(...finite);
  if (rawMin === rawMax) {
    const pad = rawMin === 0 ? 1 : Math.max(1, Math.abs(rawMin) * 0.02);
    rawMin -= pad;
    rawMax += pad;
  } else {
    const pad = (rawMax - rawMin) * 0.08;
    rawMin -= pad;
    rawMax += pad;
  }

  const range = rawMax - rawMin;
  const rawStep = range / Math.max(2, desiredTicks - 1);
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 4 ? 4 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;

  const roundClean = (v) => Number(v.toFixed(6));
  const niceMin = roundClean(Math.floor(rawMin / step) * step);
  const niceMax = roundClean(Math.ceil(rawMax / step) * step);

  const ticks = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(roundClean(v));
  }

  return {
    min: niceMin,
    max: niceMax,
    span: Math.max(1e-6, niceMax - niceMin),
    ticks,
  };
}

/**
 * Binary-searches an SVG path using getPointAtLength() to resolve the exact (x, y)
 * directly on the rendered curve for cursor X.
 */
export function findPointOnSvgPathAtX(pathEl, targetX, totalLength, fallbackCoords = []) {
  if (fallbackCoords.length === 1) {
    return { x: fallbackCoords[0].x, y: fallbackCoords[0].y };
  }

  const minX = fallbackCoords.length > 0 ? fallbackCoords[0].x : targetX;
  const maxX = fallbackCoords.length > 0 ? fallbackCoords[fallbackCoords.length - 1].x : targetX;
  const clampedX = Math.max(minX, Math.min(maxX, targetX));

  if (pathEl && typeof pathEl.getPointAtLength === 'function' && totalLength > 0) {
    let lo = 0;
    let hi = totalLength;
    let best = pathEl.getPointAtLength(0);
    for (let iter = 0; iter < 22; iter += 1) {
      const mid = (lo + hi) * 0.5;
      const pt = pathEl.getPointAtLength(mid);
      best = pt;
      if (Math.abs(pt.x - clampedX) <= 0.15) break;
      if (pt.x < clampedX) lo = mid;
      else hi = mid;
    }
    return { x: best.x, y: best.y };
  }

  if (fallbackCoords.length === 0) return { x: clampedX, y: 0 };
  for (let i = 0; i < fallbackCoords.length - 1; i += 1) {
    const a = fallbackCoords[i];
    const b = fallbackCoords[i + 1];
    if (clampedX >= a.x && clampedX <= b.x) {
      const span = b.x - a.x;
      const t = span > 0 ? (clampedX - a.x) / span : 0;
      return { x: clampedX, y: a.y + (b.y - a.y) * t };
    }
  }
  const last = fallbackCoords[fallbackCoords.length - 1];
  return { x: last.x, y: last.y };
}

/**
 * Resolves the active milestone index along the curve as the cursor glides horizontally:
 * Before reaching Trade #1 -> 0 (Starting Baseline); reaching/crossing Trade #k -> k.
 */
export function resolveEquityMilestoneIndex(coords = [], cursorX = 0) {
  if (!coords || coords.length <= 1) return 0;
  for (let i = coords.length - 1; i >= 1; i -= 1) {
    if (cursorX >= coords[i].x - 0.5) {
      return i;
    }
  }
  return 0;
}

/**
 * Builds the subtitle for equity curve hover tooltips:
 * Only index 0 (Start) receives "Account baseline"; real trades display attribution.
 */
export function formatEquityTradeSubtitle(datum) {
  if (!datum || Number(datum.index ?? 0) === 0) {
    return 'Account baseline';
  }
  const rawSide = datum.position ? String(datum.position).toUpperCase() : '';
  const sideLabel = rawSide === 'BUY' ? 'LONG' : rawSide === 'SELL' ? 'SHORT' : rawSide;
  const symbol = datum.symbol ? String(datum.symbol).toUpperCase() : '';
  const extra =
    datum.strategyName && datum.strategyName !== 'Unassigned / Discretionary'
      ? datum.strategyName
      : datum.accountName || '';

  const parts = [symbol, sideLabel, extra].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Executed trade';
}
