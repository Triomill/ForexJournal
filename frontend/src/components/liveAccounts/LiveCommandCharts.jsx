import { useId, useMemo, useState } from 'react';
import { CalendarDays, TrendingUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AnalyticsTooltip from '../AnalyticsTooltip.jsx';
import { ChartEmptyPlaceholder } from '../analytics/AnalyticsChartsSuite.jsx';
import { formatCompactAxisMoney, formatMoney } from '../analytics/chartUtils.js';
import {
  BUTTER_TOOLTIP_PROPS,
  CHART_ANIMATION,
  CROSSHAIR_CURSOR_STYLE,
  renderSmoothActivePieSector,
  SMOOTH_TOOLTIP_PROPS,
} from '../../config/chartMotion.js';

const AXIS_TICK = { fill: 'var(--chart-axis)', fontSize: 11 };
const GRID_STROKE = 'var(--chart-grid)';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function computeSpan(items, getter) {
  const nums = (items || []).map(getter).map(Number).filter(Number.isFinite);
  if (nums.length === 0) return null;
  return Math.max(...nums) - Math.min(...nums);
}

/**
 * Smooth Recharts Equity Area overlaid with stepped dashed Net Capital Invested baseline.
 * Automatically masks monetary axis/values when privacyMode is enabled.
 */
export function EquityVsDepositsChart({
  series = [],
  currency = 'USD',
  privacyMode = false,
  height = 295,
  showHwm = true,
}) {
  const uid = useId().replace(/:/g, '');

  const chartData = useMemo(() => {
    if (!series || series.length === 0) return [];
    const base = Number(series[0]?.netCapitalInvested || series[0]?.equity || 1);
    let runningHwm = -Infinity;
    let prevEquity = null;

    return series.map((pt, idx) => {
      const invested = Number(pt.netCapitalInvested ?? 0);
      const equity = Number(pt.equity ?? 0);
      const tradingPnl = Number(pt.cumulativeTradingPnl ?? 0);
      const denom = invested > 0 ? invested : base > 0 ? base : 1;
      const equityPct = Number(((tradingPnl / denom) * 100).toFixed(2));

      if (equity > runningHwm) runningHwm = equity;
      const drawdownAmount = Math.max(0, Number((runningHwm - equity).toFixed(2)));
      const drawdownPercent =
        runningHwm > 0 ? Number(((drawdownAmount / runningHwm) * 100).toFixed(2)) : 0;
      const recoveryNeededPercent =
        drawdownAmount > 0 && equity > 0
          ? Number(((drawdownAmount / equity) * 100).toFixed(2))
          : 0;
      const stepDelta =
        prevEquity !== null ? Number((equity - prevEquity).toFixed(2)) : 0;
      prevEquity = equity;

      return {
        ...pt,
        idx,
        label: idx === 0 ? 'Start' : String(pt.date || '').slice(5) || `#${idx}`,
        equityPct,
        baselinePct: 0,
        runningHwm,
        drawdownAmount,
        drawdownPercent,
        recoveryNeededPercent,
        stepDelta,
      };
    });
  }, [series]);

  if (!chartData || chartData.length <= 1) {
    return (
      <ChartEmptyPlaceholder
        icon={<TrendingUp size={14} />}
        statusLabel="Awaiting First Trade"
        text={
          chartData?.length === 1
            ? 'Opening balance recorded — log your first closed trade or deposit to trace your growth curve.'
            : 'Add an account or log closed trades to trace your balance curve over time.'
        }
      />
    );
  }

  const last = chartData[chartData.length - 1];
  const isPositive = Number(last?.cumulativeTradingPnl ?? 0) >= 0;
  const strokeColor = isPositive ? 'var(--signal-profit)' : 'var(--signal-loss)';
  const gradId = `liveEqGrad_${uid}`;
  const equitySpan = computeSpan(chartData, (d) => d.equity);
  const hasDrawdown = chartData.some((d) => d.drawdownAmount > 0);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={chartData} margin={{ top: 14, right: 16, left: 4, bottom: 6 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.32} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            axisLine={{ stroke: 'var(--chart-axis-line)' }}
            tickLine={false}
            minTickGap={30}
          />
          <YAxis
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={privacyMode ? 54 : 76}
            domain={['auto', 'auto']}
            tickFormatter={(v) =>
              privacyMode
                ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(1)}%`
                : formatCompactAxisMoney(v, currency, equitySpan)
            }
          />
          <Tooltip
            cursor={CROSSHAIR_CURSOR_STYLE}
            position={{ y: 8 }}
            allowEscapeViewBox={{ x: false, y: true }}
            {...BUTTER_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => (d.idx === 0 ? 'Starting Deposit' : d.date)}
                subtitleFormatter={(d) => {
                  if (privacyMode) return 'Amounts hidden (% View)';
                  if (d.idx === 0) return 'Opening Balance';
                  const sign = d.stepDelta > 0 ? '+' : '';
                  return `Change from Previous: ${sign}${formatMoney(d.stepDelta, currency)}`;
                }}
                badgeFormatter={(d) => ({
                  text:
                    d.drawdownPercent > 0
                      ? `-${d.drawdownPercent}% Below High`
                      : `${d.equityPct >= 0 ? '+' : ''}${d.equityPct}% Gain`,
                  tone:
                    d.drawdownPercent > 0 ? 'loss' : d.equityPct >= 0 ? 'win' : 'loss',
                })}
                rowsFormatter={(d) =>
                  privacyMode
                    ? [
                        {
                          label: 'Trading Return',
                          value: `${d.equityPct >= 0 ? '+' : ''}${d.equityPct}%`,
                          dotColor: strokeColor,
                          tone: d.equityPct >= 0 ? 'text-profit' : 'text-loss',
                        },
                        {
                          label: 'Drop from High',
                          value:
                            d.drawdownPercent > 0 ? `-${d.drawdownPercent}%` : 'At All-Time High',
                          tone: d.drawdownPercent > 0 ? 'text-loss' : 'text-profit',
                        },
                        { label: 'Balance', value: '••••••' },
                      ]
                    : [
                        {
                          label: 'Balance',
                          value: formatMoney(d.equity, currency),
                          dotColor: strokeColor,
                        },
                        {
                          label: 'Money Put In',
                          value: formatMoney(d.netCapitalInvested, currency),
                          dotColor: '#38bdf8',
                        },
                        {
                          label: 'Trading Profit',
                          value: formatMoney(d.cumulativeTradingPnl, currency, {
                            signed: d.cumulativeTradingPnl !== 0,
                          }),
                          tone: d.cumulativeTradingPnl >= 0 ? 'text-profit' : 'text-loss',
                        },
                        {
                          label: 'Highest Balance',
                          value: formatMoney(d.runningHwm, currency),
                          dotColor: '#f59e0b',
                        },
                        {
                          label: 'Drop from High',
                          value:
                            d.drawdownAmount > 0
                              ? `-${formatMoney(d.drawdownAmount, currency)} (+${d.recoveryNeededPercent}% to recover)`
                              : 'At All-Time High',
                          tone: d.drawdownAmount > 0 ? 'text-loss' : 'text-profit',
                        },
                      ]
                }
              />
            }
          />
          <Area
            type="monotone"
            dataKey={privacyMode ? 'equityPct' : 'equity'}
            name="Account Equity"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={`url(#${gradId})`}
            dot={false}
            activeDot={{ r: 5, fill: strokeColor, stroke: 'var(--chart-dot-bg)', strokeWidth: 2 }}
            {...CHART_ANIMATION}
          />
          <Line
            type="stepAfter"
            dataKey={privacyMode ? 'baselinePct' : 'netCapitalInvested'}
            name="Net Capital Invested"
            stroke="var(--series-1)"
            strokeWidth={1.7}
            strokeDasharray="5 4"
            dot={false}
            activeDot={false}
            {...CHART_ANIMATION}
          />
          {showHwm && !privacyMode && hasDrawdown && (
            <Line
              type="stepAfter"
              dataKey="runningHwm"
              name="High-Water Mark"
              stroke="var(--signal-caution)"
              strokeOpacity={0.75}
              strokeWidth={1.35}
              strokeDasharray="2 4"
              dot={false}
              activeDot={false}
              {...CHART_ANIMATION}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Classic Myfxbook/FX Blue Year x Month Return Heatmap with $ / % toggle.
 */
export function MonthlyReturnHeatmap({
  heatmap = [],
  currency = 'USD',
  privacyMode = false,
}) {
  const [mode, setMode] = useState('PCT'); // 'PCT' | 'MONEY'
  const effectiveMode = privacyMode ? 'PCT' : mode;

  if (!heatmap || heatmap.length === 0) {
    return (
      <ChartEmptyPlaceholder
        icon={<CalendarDays size={14} />}
        text="Close trades across months to populate your Myfxbook-style monthly return grid."
      />
    );
  }

  function cellToneStyle(val, count) {
    if (!count) return undefined;
    if (val > 0) {
      return {
        background: 'var(--signal-profit-soft)',
        borderColor: 'var(--signal-profit-border)',
        color: 'var(--signal-profit-text)',
      };
    }
    if (val < 0) {
      return {
        background: 'var(--signal-loss-soft)',
        borderColor: 'var(--signal-loss-border)',
        color: 'var(--signal-loss-text)',
      };
    }
    return undefined;
  }

  return (
    <div className="live-heatmap-wrap">
      <div className="live-heatmap-toolbar">
        <span className="muted" style={{ fontSize: '0.76rem' }}>
          Hover any month for trade count &amp; net P/L
        </span>
        <div className="seg-control">
          <button
            type="button"
            className={`seg-btn ${effectiveMode === 'PCT' ? 'active' : ''}`}
            onClick={() => setMode('PCT')}
          >
            %
          </button>
          <button
            type="button"
            className={`seg-btn ${effectiveMode === 'MONEY' ? 'active' : ''}`}
            disabled={privacyMode}
            onClick={() => setMode('MONEY')}
            title={privacyMode ? 'Disable Privacy Mode to show currency values' : undefined}
          >
            {currency}
          </button>
        </div>
      </div>

      <div className="live-heatmap-scroll">
        <table className="live-heatmap-table">
          <thead>
            <tr>
              <th>Year</th>
              {MONTH_NAMES.map((m) => (
                <th key={m}>{m}</th>
              ))}
              <th>YTD</th>
            </tr>
          </thead>
          <tbody>
            {heatmap.map((row) => (
              <tr key={row.year}>
                <th scope="row" className="mono-num">
                  {row.year}
                </th>
                {MONTH_NAMES.map((mName, idx) => {
                  const cell = row.months?.[idx + 1] || { pnl: 0, returnPercent: 0, tradesCount: 0 };
                  const hasTrades = cell.tradesCount > 0;
                  const val = effectiveMode === 'PCT' ? cell.returnPercent : cell.pnl;
                  const display = !hasTrades
                    ? '—'
                    : effectiveMode === 'PCT'
                      ? `${cell.returnPercent > 0 ? '+' : ''}${cell.returnPercent.toFixed(1)}%`
                      : formatCompactAxisMoney(cell.pnl, currency, Math.abs(cell.pnl));

                  const tooltip = hasTrades
                    ? `${mName} ${row.year}: ${cell.tradesCount} trade(s) · ${
                        privacyMode
                          ? `${cell.returnPercent >= 0 ? '+' : ''}${cell.returnPercent}%`
                          : `${formatMoney(cell.pnl, currency, { signed: cell.pnl !== 0 })} (${
                              cell.returnPercent >= 0 ? '+' : ''
                            }${cell.returnPercent}%)`
                      }`
                    : `${mName} ${row.year}: No closed trades`;

                  return (
                    <td
                      key={`${row.year}-${mName}`}
                      className={`live-heatmap-cell mono-num${hasTrades ? ' active' : ''}`}
                      style={cellToneStyle(cell.returnPercent, cell.tradesCount)}
                      title={tooltip}
                    >
                      {display}
                    </td>
                  );
                })}
                <td
                  className={`live-heatmap-cell live-heatmap-ytd mono-num${
                    row.ytdPnl > 0 ? ' pos' : row.ytdPnl < 0 ? ' neg' : ''
                  }`}
                >
                  {effectiveMode === 'PCT'
                    ? `${row.ytdReturnPercent > 0 ? '+' : ''}${row.ytdReturnPercent.toFixed(1)}%`
                    : formatMoney(row.ytdPnl, currency, { signed: row.ytdPnl !== 0 })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Lightweight responsive SVG sparkline for inside each Personal Account card.
 */
export function AccountMiniSparkline({ points = [], positive = true, width = 92, height = 28 }) {
  if (!points || points.length < 2) {
    return (
      <svg width={width} height={height} className="live-mini-sparkline" aria-hidden="true">
        <line
          x1="2"
          y1={height / 2}
          x2={width - 2}
          y2={height / 2}
          stroke="rgba(148, 163, 184, 0.3)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }

  const values = points.map((p) => Number(p.equity ?? 0));
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;
  const pad = 3;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;

  const coords = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * usableW;
    const y = pad + (1 - (v - minVal) / span) * usableH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const color = positive ? 'var(--signal-profit)' : 'var(--signal-loss)';

  return (
    <svg width={width} height={height} className="live-mini-sparkline" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

/**
 * Interactive Donut matching Prop Tracker's PropCapitalAllocationDonut:
 * splits personal capital across Live Capital, House Money, Demo Sandbox, and Archived.
 */
export function LiveCapitalAllocationDonut({
  accounts = [],
  currency = 'USD',
  currencyConflict = false,
  privacyMode = false,
  height = 190,
}) {
  const [activeIndex, setActiveIndex] = useState(null);

  const buckets = {
    HOUSE_MONEY: {
      key: 'HOUSE_MONEY',
      label: 'House Money',
      value: 0,
      count: 0,
      color: 'var(--signal-caution)',
      badgeTone: 'win',
    },
    LIVE: {
      key: 'LIVE',
      label: 'Live Capital',
      value: 0,
      count: 0,
      color: 'var(--signal-profit)',
      badgeTone: 'win',
    },
    DEMO: {
      key: 'DEMO',
      label: 'Demo Sandbox',
      value: 0,
      count: 0,
      color: 'var(--series-1)',
      badgeTone: 'info',
    },
    ARCHIVED: {
      key: 'ARCHIVED',
      label: 'Archived',
      value: 0,
      count: 0,
      color: '#64748b',
      badgeTone: 'muted',
    },
  };

  let activeEquity = 0;
  for (const acc of accounts) {
    const cap = Math.max(0, Number(acc.currentBalance ?? acc.startingBalance ?? 0));
    if (acc.status === 'ARCHIVED') {
      buckets.ARCHIVED.value += cap;
      buckets.ARCHIVED.count += 1;
    } else if (acc.cashflowsSummary?.isHouseMoney) {
      buckets.HOUSE_MONEY.value += cap;
      buckets.HOUSE_MONEY.count += 1;
      activeEquity += cap;
    } else if (acc.accountType === 'LIVE') {
      buckets.LIVE.value += cap;
      buckets.LIVE.count += 1;
      activeEquity += cap;
    } else {
      buckets.DEMO.value += cap;
      buckets.DEMO.count += 1;
      activeEquity += cap;
    }
  }

  const slices = Object.values(buckets).filter((b) => b.value > 0 || b.count > 0);
  const totalValue = slices.reduce((sum, s) => sum + s.value, 0);

  if (currencyConflict) {
    return (
      <ChartEmptyPlaceholder
        icon="◔"
        text="Mixed currencies detected — filter Live or Demo to inspect allocation."
        isRing
      />
    );
  }

  if (slices.length === 0 || totalValue <= 0) {
    return (
      <ChartEmptyPlaceholder
        icon="◔"
        text="Add a Live or Demo account to view your capital allocation."
        isRing
      />
    );
  }

  const enriched = slices
    .filter((s) => s.value > 0)
    .map((s) => ({
      ...s,
      sharePct: ((s.value / totalValue) * 100).toFixed(1),
    }));
  const activeSlice = activeIndex !== null ? enriched[activeIndex] || null : null;

  return (
    <div className="an-donut-rechart-wrap">
      <div className="an-donut-canvas-wrap">
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={enriched}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius="58%"
              outerRadius="84%"
              paddingAngle={enriched.length > 1 ? 3 : 0}
              stroke="var(--chart-donut-stroke)"
              strokeWidth={2}
              activeIndex={activeIndex ?? undefined}
              activeShape={renderSmoothActivePieSector}
              onMouseEnter={(_, idx) => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              {...CHART_ANIMATION}
            >
              {enriched.map((entry, idx) => (
                <Cell
                  key={entry.key}
                  fill={entry.color}
                  fillOpacity={activeIndex !== null && activeIndex !== idx ? 0.45 : 1}
                />
              ))}
            </Pie>
            <Tooltip
              {...SMOOTH_TOOLTIP_PROPS}
              content={
                <AnalyticsTooltip
                  titleFormatter={(d) => d.label}
                  subtitleFormatter={(d) => `${d.count} account(s)`}
                  badgeFormatter={(d) => ({ text: `${d.sharePct}%`, tone: d.badgeTone })}
                  rowsFormatter={(d) => [
                    {
                      label: 'Equity',
                      value: privacyMode ? '••••••' : formatMoney(d.value, currency),
                    },
                    { label: 'Share', value: `${d.sharePct}%` },
                    { label: 'Accounts', value: String(d.count) },
                  ]}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>

        <div
          className="an-donut-center-overlay"
          style={{ zIndex: 1, pointerEvents: 'none' }}
          aria-hidden="true"
        >
          <strong className="mono-num" style={activeSlice ? { color: activeSlice.color } : undefined}>
            {activeSlice
              ? `${activeSlice.sharePct}%`
              : privacyMode
                ? '••••'
                : formatCompactAxisMoney(activeEquity, currency, activeEquity)}
          </strong>
          <span>{activeSlice ? activeSlice.label : 'Personal Eq'}</span>
        </div>
      </div>

      <div className="an-donut-legend">
        {enriched.map((s, idx) => (
          <div
            key={s.key}
            className={`an-donut-legend-row${activeIndex === idx ? ' active' : ''}`}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
          >
            <div className="an-donut-legend-left">
              <span className="an-donut-swatch" style={{ background: s.color }} />
              <span className="an-donut-legend-name">{s.label}</span>
            </div>
            <div className="an-donut-legend-right">
              <strong className="mono-num">{s.count}</strong>
              <span className="muted mono-num">{s.sharePct}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Vertical 4-bar Capital Health & Goal Pulse mirroring Prop Tracker's LifecycleConversionFunnel.
 */
export function CapitalHealthBars({ summary = {}, accounts = [] }) {
  const recoveryPct = Math.max(0, Math.min(100, Number(summary.principalRecoveryPercent ?? 0)));

  const activeAccs = accounts.filter((a) => a.status !== 'ARCHIVED');
  const maxDd =
    activeAccs.length > 0
      ? Math.max(...activeAccs.map((a) => Number(a.drawdownAndHealth?.currentDrawdownPercent ?? 0)))
      : 0;
  const peakCushionPct = activeAccs.length > 0 ? Math.max(0, Math.round(100 - maxDd)) : 0;

  let totalTrades = 0;
  let weightedWins = 0;
  for (const a of activeAccs) {
    const cnt = Number(a.returns?.totalClosedTrades ?? 0);
    const wr = Number(a.returns?.winRate ?? 0);
    totalTrades += cnt;
    weightedWins += (wr / 100) * cnt;
  }
  const winRatePct = totalTrades > 0 ? Math.round((weightedWins / totalTrades) * 100) : 0;

  const goalAccs = activeAccs.filter((a) => a.goalProgress);
  const avgGoalPct =
    goalAccs.length > 0
      ? Math.round(
          goalAccs.reduce((s, a) => s + Number(a.goalProgress?.progressPercent ?? 0), 0) /
            goalAccs.length
        )
      : 0;

  const bars = [
    {
      key: 'REC',
      label: 'Recovered',
      pct: recoveryPct,
      display: `${Math.round(recoveryPct)}%`,
      sub: summary.isHouseMoney ? 'House $' : 'Principal',
      color: 'var(--series-1)',
    },
    {
      key: 'PEAK',
      label: 'Peak Buffer',
      pct: peakCushionPct,
      display: `${peakCushionPct}%`,
      sub: maxDd > 0 ? `-${maxDd}% DD` : 'At Peak',
      color: 'var(--signal-profit)',
    },
    {
      key: 'WR',
      label: 'Win Rate',
      pct: winRatePct,
      display: `${winRatePct}%`,
      sub: `${totalTrades}T`,
      color: 'var(--series-2)',
    },
    {
      key: 'GOAL',
      label: 'Goal Done',
      pct: avgGoalPct,
      display: goalAccs.length > 0 ? `${avgGoalPct}%` : '—',
      sub: goalAccs.length > 0 ? `${goalAccs.length} goal` : 'No goal',
      color: 'var(--signal-caution)',
    },
  ];

  return (
    <div className="prop-funnel-grid">
      {bars.map((st) => (
        <div key={st.key} className="prop-funnel-col">
          <span className="mono-num prop-funnel-pct" style={{ color: st.color }}>
            {st.display}
          </span>
          <div className="prop-funnel-track">
            <div
              className="prop-funnel-fill"
              style={{
                height: `${st.pct > 0 ? Math.max(8, Math.min(100, st.pct)) : 4}%`,
                background: st.pct > 0 ? st.color : 'rgba(148, 163, 184, 0.2)',
              }}
            />
          </div>
          <strong className="prop-funnel-lbl">{st.label}</strong>
          <span className="muted mono-num" style={{ fontSize: '0.7rem' }}>
            {st.sub}
          </span>
        </div>
      ))}
    </div>
  );
}
