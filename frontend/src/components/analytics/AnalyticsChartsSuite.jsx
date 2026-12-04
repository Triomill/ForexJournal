import { useId, useState } from 'react';
import { BarChart3, Target, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AnalyticsTooltip from '../AnalyticsTooltip.jsx';
import {
  BAR_CURSOR_STYLE,
  CHART_ANIMATION,
  CROSSHAIR_CURSOR_STYLE,
  renderSmoothActivePieSector,
  SMOOTH_TOOLTIP_PROPS,
} from '../../config/chartMotion.js';
import {
  formatCompactAxisMoney,
  formatMoney,
  formatProfitFactor,
  formatR,
} from './chartUtils.js';

const AXIS_TICK_STYLE = { fill: 'var(--chart-axis)', fontSize: 11 };
const GRID_STROKE = 'var(--chart-grid)';
const AXIS_LINE_STYLE = { stroke: 'var(--chart-axis-line)' };

function computeNumericSpan(items = [], getter) {
  const nums = items.map(getter).map(Number).filter(Number.isFinite);
  if (nums.length === 0) return null;
  return Math.max(...nums) - Math.min(...nums);
}

export function MiniWinRateArc({ winRate = 0, size = 44 }) {
  const pct = Math.max(0, Math.min(100, Number(winRate || 0)));
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);
  const color = pct >= 50 ? '#10b981' : pct > 0 ? '#f59e0b' : '#38bdf8';

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="an-mini-arc" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(148, 163, 184, 0.2)"
        strokeDasharray={pct === 0 ? '3 3' : undefined}
        strokeWidth={stroke}
      />
      {pct > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}

export function ChartEmptyPlaceholder({
  icon = '◌',
  text = 'No closed trades in this range.',
  isRing = false,
  statusLabel = 'Ready to Plot',
}) {
  const uid = useId().replace(/:/g, '');

  return (
    <div className="an-empty-state">
      {/* Subtle ghost telemetry SVG silhouette behind the frosted status badge */}
      {isRing ? (
        <svg
          className="an-empty-ghost-svg ring"
          viewBox="0 0 180 120"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <circle
            cx="90"
            cy="60"
            r="42"
            fill="none"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth="10"
            strokeDasharray="78 18 52 18 42 56"
            strokeLinecap="round"
          />
          <circle
            cx="90"
            cy="60"
            r="42"
            fill="none"
            stroke="rgba(16, 185, 129, 0.16)"
            strokeWidth="10"
            strokeDasharray="60 204"
            strokeDashoffset="-96"
            strokeLinecap="round"
          />
          <circle
            cx="90"
            cy="60"
            r="26"
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        </svg>
      ) : (
        <svg
          className="an-empty-ghost-svg"
          viewBox="0 0 420 140"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`ghostGrad_${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1="0" y1="35" x2="420" y2="35" stroke="rgba(148,163,184,0.08)" strokeDasharray="4 4" />
          <line x1="0" y1="75" x2="420" y2="75" stroke="rgba(148,163,184,0.08)" strokeDasharray="4 4" />
          <line x1="0" y1="112" x2="420" y2="112" stroke="rgba(148,163,184,0.08)" strokeDasharray="4 4" />
          <path
            d="M 0 112 C 55 108, 80 86, 132 90 C 184 94, 212 62, 268 66 C 322 70, 355 34, 420 26 L 420 140 L 0 140 Z"
            fill={`url(#ghostGrad_${uid})`}
          />
          <path
            d="M 0 112 C 55 108, 80 86, 132 90 C 184 94, 212 62, 268 66 C 322 70, 355 34, 420 26"
            fill="none"
            stroke="rgba(56, 189, 248, 0.34)"
            strokeWidth="2"
            strokeDasharray="6 5"
          />
        </svg>
      )}

      <div className="an-empty-content">
        <span className="an-empty-pill">
          <span aria-hidden="true">{icon}</span>
          <span>{statusLabel}</span>
        </span>
        <p className="muted">{text}</p>
      </div>
    </div>
  );
}

export function EquityCurveRechart({
  points = [],
  unitMode = 'USD',
  currency = 'USD',
  startingBalance = 0,
  isPositive = true,
  height = 360,
}) {
  const uid = useId().replace(/:/g, '');
  if (!points || points.length <= 1) {
    return (
      <ChartEmptyPlaceholder
        icon={<TrendingUp size={14} />}
        text="Log closed trades to plot your interactive equity curve."
      />
    );
  }

  const strokeColor = isPositive ? 'var(--signal-profit)' : 'var(--signal-loss)';
  const dataKey = unitMode === 'R' ? 'cumulativeR' : 'equity';
  const baseline = unitMode === 'R' ? 0 : Number(startingBalance ?? 0);
  const gradId = `anEqFill_${uid}`;
  const equitySpan = computeNumericSpan(points, (p) => p[dataKey]);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={points} margin={{ top: 12, right: 18, left: 6, bottom: 6 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.38} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={AXIS_TICK_STYLE}
            axisLine={false}
            tickLine={false}
            width={78}
            domain={['auto', 'auto']}
            tickFormatter={(v) =>
              unitMode === 'R'
                ? `${Number(v).toFixed(1)}R`
                : formatCompactAxisMoney(v, currency, equitySpan)
            }
          />
          <ReferenceLine y={baseline} stroke="var(--border-strong)" strokeDasharray="4 4" />
          <Tooltip
            cursor={CROSSHAIR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => (d.index === 0 ? 'Starting Baseline' : `Trade #${d.index} · ${d.tradeDate || d.label}`)}
                subtitleFormatter={(d) => (d.symbol ? `${d.symbol}${d.position ? ` · ${d.position}` : ''}` : 'Account baseline')}
                badgeFormatter={(d) => {
                  if (d.index === 0) return null;
                  if (unitMode === 'R') {
                    const r = Number(d.rMultiple ?? 0);
                    return { text: formatR(r), tone: r >= 0 ? 'win' : 'loss' };
                  }
                  const pnl = Number(d.pnl ?? 0);
                  return { text: formatMoney(pnl, currency, { signed: true }), tone: pnl >= 0 ? 'win' : 'loss' };
                }}
                rowsFormatter={(d) => [
                  {
                    label: unitMode === 'R' ? 'Cumulative R' : 'Account Equity',
                    value: unitMode === 'R' ? formatR(d.cumulativeR) : formatMoney(d.equity, currency),
                    tone:
                      unitMode === 'R'
                        ? (d.cumulativeR ?? 0) >= 0 ? 'text-profit' : 'text-loss'
                        : (d.equity ?? 0) >= baseline ? 'text-profit' : 'text-loss',
                  },
                  ...(d.index > 0 && unitMode !== 'R'
                    ? [
                        {
                          label: 'Cumulative P&L',
                          value: formatMoney(d.cumulativePnl, currency, { signed: true }),
                          tone: (d.cumulativePnl ?? 0) >= 0 ? 'text-profit' : 'text-loss',
                        },
                      ]
                    : []),
                  ...(d.index > 0
                    ? [
                        {
                          label: 'Trade P&L',
                          value:
                            d.pnl !== null && d.pnl !== undefined
                              ? `${formatMoney(d.pnl, currency, { signed: true })} (${formatR(d.rMultiple)})`
                              : formatR(d.rMultiple),
                          tone: (d.pnl ?? d.rMultiple ?? 0) >= 0 ? 'text-profit' : 'text-loss',
                        },
                      ]
                    : []),
                  ...(d.symbol ? [{ label: 'Symbol', value: d.symbol }] : []),
                ]}
              />
            }
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={strokeColor}
            strokeWidth={2.4}
            fill={`url(#${gradId})`}
            activeDot={{ r: 6, fill: 'var(--chart-dot-bg)', stroke: strokeColor, strokeWidth: 2.5 }}
            dot={points.length <= 24 ? { r: 2.5, fill: strokeColor, strokeWidth: 0 } : false}
            {...CHART_ANIMATION}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DrawdownAreaRechart({
  points = [],
  unitMode = 'USD',
  currency = 'USD',
  height = 270,
}) {
  const uid = useId().replace(/:/g, '');
  if (!points || points.length <= 1) {
    return (
      <ChartEmptyPlaceholder
        icon={<TrendingDown size={14} />}
        text="Log closed trades to inspect underwater drawdown depth."
      />
    );
  }

  const dataKey = unitMode === 'R' ? 'drawdownR' : unitMode === 'PCT' ? 'drawdownPercent' : 'drawdownAmount';
  const gradId = `anDdFill_${uid}`;
  const ddSpan = computeNumericSpan(points, (p) => p[dataKey]);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={points} margin={{ top: 10, right: 14, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--signal-loss)" stopOpacity={0.05} />
              <stop offset="100%" stopColor="var(--signal-loss)" stopOpacity={0.38} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={AXIS_TICK_STYLE}
            axisLine={false}
            tickLine={false}
            width={70}
            domain={['auto', 0]}
            tickFormatter={(v) =>
              unitMode === 'R'
                ? `${Number(v).toFixed(1)}R`
                : unitMode === 'PCT'
                  ? `${Number(v).toFixed(1)}%`
                  : formatCompactAxisMoney(v, currency, ddSpan)
            }
          />
          <ReferenceLine y={0} stroke="var(--border-strong)" strokeDasharray="4 4" />
          <Tooltip
            cursor={CROSSHAIR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => (d.index === 0 ? 'High-Water Mark' : `Trade #${d.index} · ${d.tradeDate || d.label}`)}
                subtitleFormatter={() => 'Underwater drawdown from peak equity'}
                badgeFormatter={(d) => {
                  const val = Number(d[dataKey] ?? 0);
                  return { text: val < 0 ? 'In Drawdown' : 'At Peak', tone: val < 0 ? 'loss' : 'win' };
                }}
                rowsFormatter={(d) => [
                  ...(d.drawdownAmount !== null && d.drawdownAmount !== undefined
                    ? [
                        {
                          label: 'Drawdown ($)',
                          value: formatMoney(d.drawdownAmount, currency, { signed: true }),
                          tone: d.drawdownAmount < 0 ? 'text-loss' : 'text-profit',
                        },
                      ]
                    : []),
                  ...(d.drawdownPercent !== undefined && unitMode !== 'R'
                    ? [
                        {
                          label: 'Drawdown (%)',
                          value: `${Number(d.drawdownPercent).toFixed(2)}%`,
                          tone: d.drawdownPercent < 0 ? 'text-loss' : 'text-profit',
                        },
                      ]
                    : []),
                  ...(d.drawdownR !== undefined
                    ? [
                        {
                          label: 'Drawdown (R)',
                          value: formatR(d.drawdownR),
                          tone: d.drawdownR < 0 ? 'text-loss' : 'text-profit',
                        },
                      ]
                    : []),
                  ...(d.tradeDate ? [{ label: 'Date', value: d.tradeDate }] : []),
                ]}
              />
            }
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke="var(--signal-loss)"
            strokeWidth={2.3}
            fill={`url(#${gradId})`}
            activeDot={{ r: 6, fill: 'var(--chart-dot-bg)', stroke: 'var(--signal-loss)', strokeWidth: 2.5 }}
            {...CHART_ANIMATION}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TraderEdgeRadarRechart({ radarModel, showBenchmark = true, height = 270 }) {
  const { axes = [], compositeScore = 0, tierLabel = 'No Data' } = radarModel || {};
  const scoreColor =
    compositeScore >= 75 ? 'var(--signal-profit)' : compositeScore >= 50 ? 'var(--accent-primary)' : 'var(--signal-caution)';

  return (
    <div className="an-radar-container">
      <div className="an-rechart-box">
        <ResponsiveContainer width="100%" height={height}>
          <RadarChart data={axes} cx="50%" cy="50%" outerRadius="74%">
            <PolarGrid stroke="var(--chart-grid)" />
            <PolarAngleAxis dataKey="axis" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontWeight: 600 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            {showBenchmark && (
              <Radar
                name="Inst. Target"
                dataKey="benchmark"
                stroke="var(--text-muted)"
                strokeDasharray="4 4"
                fill="var(--border-subtle)"
                fillOpacity={1}
                {...CHART_ANIMATION}
              />
            )}
            <Radar
              name="Trader Edge"
              dataKey="score"
              stroke={scoreColor}
              strokeWidth={2.3}
              fill={scoreColor}
              fillOpacity={0.24}
              dot={{ r: 3.5, fill: 'var(--chart-dot-bg)', stroke: scoreColor, strokeWidth: 2 }}
              activeDot={{ r: 6, fill: scoreColor, stroke: 'var(--chart-dot-bg)', strokeWidth: 2 }}
              {...CHART_ANIMATION}
            />
            <Tooltip
              {...SMOOTH_TOOLTIP_PROPS}
              content={
                <AnalyticsTooltip
                  titleFormatter={(d) => d.label}
                  subtitleFormatter={(d) => d.targetText}
                  badgeFormatter={(d) => ({
                    text: `${d.score} / 100`,
                    tone: d.score >= 70 ? 'win' : d.score >= 45 ? 'info' : 'loss',
                  })}
                  rowsFormatter={(d) => [
                    { label: 'Edge Score', value: `${d.score} / 100` },
                    { label: 'Actual Value', value: d.displayValue },
                    {
                      label: 'vs. Target',
                      value:
                        d.score >= d.benchmark
                          ? `+${d.score - d.benchmark} pts`
                          : `${d.score - d.benchmark} pts`,
                      tone: d.score >= d.benchmark ? 'text-profit' : 'text-loss',
                    },
                  ]}
                />
              }
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="an-radar-footer">
        <span className="an-radar-score-pill" style={{ borderColor: `${scoreColor}66`, color: scoreColor }}>
          <strong>{compositeScore}</strong> / 100 · {tierLabel}
        </span>
      </div>
    </div>
  );
}

export function DonutDistributionRechart({
  segments = [],
  centerValue = '0',
  centerLabel = 'Total',
  emptyText = 'No breakdown data in this range.',
  height = 215,
}) {
  const [activeIndex, setActiveIndex] = useState(null);
  const valid = (segments || []).filter((s) => Number(s.value) > 0);
  const total = valid.reduce((sum, s) => sum + Number(s.value), 0);

  if (valid.length === 0 || total <= 0) {
    return <ChartEmptyPlaceholder icon="◔" text={emptyText} isRing />;
  }

  const enriched = valid.map((s) => ({
    ...s,
    sharePct: ((Number(s.value) / total) * 100).toFixed(1),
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
                  key={entry.key || entry.label}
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
                  subtitleFormatter={(d) => d.subtitle || ''}
                  badgeFormatter={(d) => ({
                    text: `${d.sharePct}%`,
                    tone: d.badgeTone || 'info',
                  })}
                  rowsFormatter={(d) =>
                    d.tooltipRows || [
                      { label: 'Count', value: String(d.value) },
                      { label: 'Share', value: `${d.sharePct}%` },
                    ]
                  }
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
            {activeSlice ? `${activeSlice.sharePct}%` : centerValue}
          </strong>
          <span>{activeSlice ? activeSlice.label : centerLabel}</span>
        </div>
      </div>

      <div className="an-donut-legend">
        {enriched.map((s, idx) => (
          <div
            key={s.key || s.label}
            className={`an-donut-legend-row${activeIndex === idx ? ' active' : ''}`}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
          >
            <div className="an-donut-legend-left">
              <span className="an-donut-swatch" style={{ background: s.color }} />
              <span className="an-donut-legend-name">{s.label}</span>
            </div>
            <div className="an-donut-legend-right">
              <strong className="mono-num">{s.rightText ?? s.value}</strong>
              <span className="muted mono-num">{s.sharePct}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DivergingVerticalBarRechart({
  items = [],
  unitMode = 'USD',
  currency = 'USD',
  emptyText = 'No data available in this range.',
  height = 240,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  if (!items || items.length === 0) {
    return <ChartEmptyPlaceholder icon={<BarChart3 size={14} />} text={emptyText} />;
  }

  const barSpan = computeNumericSpan(items, (d) => d.value);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={items}
          margin={{ top: 10, right: 12, left: 2, bottom: 4 }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={false}
          />
          <YAxis
            tick={AXIS_TICK_STYLE}
            axisLine={false}
            tickLine={false}
            width={66}
            tickFormatter={(v) =>
              unitMode === 'R'
                ? `${Number(v).toFixed(1)}R`
                : formatCompactAxisMoney(v, currency, barSpan)
            }
          />
          <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1.2} />
          <Tooltip
            cursor={BAR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => d.tooltipTitle || d.label}
                subtitleFormatter={(d) => d.subtitle || ''}
                badgeFormatter={(d) => d.badge || null}
                rowsFormatter={(d) => d.tooltipRows || []}
              />
            }
          />
          <Bar
            dataKey="value"
            radius={[4, 4, 4, 4]}
            maxBarSize={44}
            onMouseEnter={(_, idx) => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            {...CHART_ANIMATION}
          >
            {items.map((entry, idx) => (
              <Cell
                key={entry.key || `${entry.label}-${idx}`}
                fillOpacity={hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1}
                fill={
                  entry.empty
                    ? 'var(--border-hairline)'
                    : entry.color
                      ? entry.color
                      : Number(entry.value ?? 0) >= 0
                        ? 'var(--signal-profit)'
                        : 'var(--signal-loss)'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DivergingHorizontalBarRechart({
  items = [],
  unitMode = 'USD',
  currency = 'USD',
  neutralPositive = false,
  emptyText = 'No data logged yet.',
  height = 260,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  if (!items || items.length === 0) {
    return <ChartEmptyPlaceholder icon="▤" text={emptyText} />;
  }

  const computedHeight = Math.max(height, Math.min(420, items.length * 34 + 36));
  const hBarSpan = computeNumericSpan(items, (d) => d.value);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={computedHeight}>
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: 6, right: 18, left: 6, bottom: 6 }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <CartesianGrid stroke={GRID_STROKE} horizontal={false} />
          <XAxis
            type="number"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={false}
            tickFormatter={(v) =>
              neutralPositive
                ? `${v}%`
                : unitMode === 'R'
                  ? `${Number(v).toFixed(1)}R`
                  : formatCompactAxisMoney(v, currency, hBarSpan)
            }
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fill: 'var(--text-primary)', fontSize: 11.5, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
            width={112}
          />
          <ReferenceLine x={0} stroke="var(--border-strong)" strokeWidth={1.2} />
          <Tooltip
            cursor={BAR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => d.tooltipTitle || d.label}
                subtitleFormatter={(d) => d.subtitle || ''}
                badgeFormatter={(d) => d.badge || null}
                rowsFormatter={(d) => d.tooltipRows || []}
              />
            }
          />
          <Bar
            dataKey="value"
            radius={[4, 4, 4, 4]}
            maxBarSize={22}
            onMouseEnter={(_, idx) => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            {...CHART_ANIMATION}
          >
            {items.map((entry, idx) => (
              <Cell
                key={entry.key || `${entry.label}-${idx}`}
                fillOpacity={hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1}
                fill={
                  entry.color
                    ? entry.color
                    : neutralPositive
                      ? 'var(--series-1)'
                      : Number(entry.value ?? 0) >= 0
                        ? 'var(--signal-profit)'
                        : 'var(--signal-loss)'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ConvictionComboRechart({
  items = [],
  unitMode = 'USD',
  currency = 'USD',
  emptyText = 'Score entry conviction (0–100) to compare confidence vs win rate.',
  height = 240,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  if (!items || items.every((i) => i.empty)) {
    return <ChartEmptyPlaceholder icon={<Target size={14} />} text={emptyText} />;
  }

  const comboSpan = computeNumericSpan(items, (d) => d.value);

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart
          data={items}
          margin={{ top: 10, right: 8, left: 2, bottom: 4 }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK_STYLE}
            axisLine={AXIS_LINE_STYLE}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={AXIS_TICK_STYLE}
            axisLine={false}
            tickLine={false}
            width={66}
            tickFormatter={(v) =>
              unitMode === 'R'
                ? `${Number(v).toFixed(1)}R`
                : formatCompactAxisMoney(v, currency, comboSpan)
            }
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            domain={[0, 100]}
            tick={{ fill: 'var(--series-1)', fontSize: 10.5 }}
            axisLine={false}
            tickLine={false}
            width={40}
            tickFormatter={(v) => `${v}%`}
          />
          <ReferenceLine yAxisId="left" y={0} stroke="var(--border-strong)" />
          <Tooltip
            cursor={BAR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => d.tooltipTitle || d.label}
                subtitleFormatter={(d) => d.subtitle || ''}
                badgeFormatter={(d) => d.badge || null}
                rowsFormatter={(d) => d.tooltipRows || []}
              />
            }
          />
          <Bar
            yAxisId="left"
            dataKey="value"
            radius={[4, 4, 4, 4]}
            maxBarSize={44}
            onMouseEnter={(_, idx) => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            {...CHART_ANIMATION}
          >
            {items.map((entry, idx) => (
              <Cell
                key={entry.key || idx}
                fillOpacity={hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1}
                fill={
                  entry.empty
                    ? 'var(--border-hairline)'
                    : Number(entry.value ?? 0) >= 0
                      ? 'var(--signal-profit)'
                      : 'var(--signal-loss)'
                }
              />
            ))}
          </Bar>
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="winRate"
            stroke="var(--series-1)"
            strokeWidth={2.4}
            dot={{ r: 4, fill: 'var(--chart-dot-bg)', stroke: 'var(--series-1)', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: 'var(--series-1)', stroke: 'var(--chart-dot-bg)', strokeWidth: 2 }}
            {...CHART_ANIMATION}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function buildGroupTooltipRows(row, currency, conflict) {
  return [
    {
      label: 'Net P&L',
      value: conflict ? 'Multi-CCY' : formatMoney(row.netPnl ?? 0, currency, { signed: true }),
      tone: (row.netPnl ?? 0) >= 0 ? 'text-profit' : 'text-loss',
    },
    {
      label: 'Total R',
      value: formatR(row.totalR),
      tone: (row.totalR ?? 0) >= 0 ? 'text-profit' : 'text-loss',
    },
    { label: 'Win Rate', value: `${row.winRate ?? 0}% (${row.wins ?? 0}W / ${row.losses ?? 0}L)` },
    { label: 'Trades', value: String(row.trades ?? 0) },
    ...(row.profitFactor !== undefined
      ? [
          {
            label: 'Profit Factor',
            value: formatProfitFactor(row.profitFactor, row.profitFactorStatus, row.trades),
          },
        ]
      : []),
  ];
}
