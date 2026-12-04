import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  BAR_CURSOR_STYLE,
  CHART_ANIMATION,
  renderSmoothActivePieSector,
  SMOOTH_TOOLTIP_PROPS,
} from '../../config/chartMotion.js';

const AXIS_TICK = { fill: 'var(--chart-axis)', fontSize: 11 };
const GRID_STROKE = 'var(--chart-grid)';

function spanOf(items, fn) {
  const nums = (items || []).map(fn).map(Number).filter(Number.isFinite);
  if (nums.length === 0) return null;
  return Math.max(...nums) - Math.min(...nums);
}

/**
 * Grouped Recharts BarChart comparing Fees Paid (crimson) vs Payouts Received (emerald) per Prop Firm.
 */
export function FirmCashflowRoiChart({
  firmComparison = [],
  currency = 'USD',
  height = 245,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  if (!firmComparison || firmComparison.length === 0) {
    return (
      <ChartEmptyPlaceholder
        icon={<BarChart3 size={14} />}
        text="Add prop firm accounts or log payouts to compare firm cash-flow ROI."
      />
    );
  }

  const maxSpan = Math.max(
    spanOf(firmComparison, (f) => f.feesPaid) ?? 0,
    spanOf(firmComparison, (f) => f.payoutsReceived) ?? 0
  );

  return (
    <div className="an-rechart-box">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={firmComparison}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <CartesianGrid stroke={GRID_STROKE} vertical={false} />
          <XAxis
            dataKey="firmName"
            tick={AXIS_TICK}
            axisLine={{ stroke: 'var(--chart-axis-line)' }}
            tickLine={false}
          />
          <YAxis
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={68}
            tickFormatter={(v) => formatCompactAxisMoney(v, currency, maxSpan)}
          />
          <Tooltip
            cursor={BAR_CURSOR_STYLE}
            {...SMOOTH_TOOLTIP_PROPS}
            content={
              <AnalyticsTooltip
                titleFormatter={(d) => d.firmName}
                subtitleFormatter={(d) =>
                  `${d.accountsCount} accounts · ${d.fundedCount} funded · ${d.failedCount} failed`
                }
                badgeFormatter={(d) => ({
                  text: `${d.roiPercent > 0 ? `+${d.roiPercent}%` : `${d.roiPercent}%`} ROI`,
                  tone: d.netCash >= 0 ? 'win' : 'loss',
                })}
                rowsFormatter={(d) => [
                  {
                    label: 'Payouts Received',
                    value: formatMoney(d.payoutsReceived, currency),
                    tone: 'text-profit',
                  },
                  {
                    label: 'Fees Paid',
                    value: formatMoney(d.feesPaid, currency),
                    tone: 'text-loss',
                  },
                  {
                    label: 'Net Cash',
                    value: formatMoney(d.netCash, currency, { signed: d.netCash !== 0 }),
                    tone: d.netCash >= 0 ? 'text-profit' : 'text-loss',
                  },
                  {
                    label: 'ROI %',
                    value: `${d.roiPercent > 0 ? '+' : ''}${d.roiPercent}%`,
                    tone: d.netCash >= 0 ? 'text-profit' : 'text-loss',
                  },
                ]}
              />
            }
          />
          <Bar
            dataKey="feesPaid"
            name="Fees Paid"
            fill="var(--signal-loss)"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
            onMouseEnter={(_, idx) => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            {...CHART_ANIMATION}
          >
            {firmComparison.map((entry, idx) => (
              <Cell
                key={`fee-${entry.firmName || idx}`}
                fill="var(--signal-loss)"
                fillOpacity={hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1}
              />
            ))}
          </Bar>
          <Bar
            dataKey="payoutsReceived"
            name="Payouts Received"
            fill="var(--signal-profit)"
            radius={[4, 4, 0, 0]}
            maxBarSize={30}
            onMouseEnter={(_, idx) => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            {...CHART_ANIMATION}
          >
            {firmComparison.map((entry, idx) => (
              <Cell
                key={`pay-${entry.firmName || idx}`}
                fill="var(--signal-profit)"
                fillOpacity={hoveredIdx !== null && hoveredIdx !== idx ? 0.45 : 1}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Interactive Donut splitting prop capital across Phase 1, Phase 2, Funded, and Failed.
 */
export function PropCapitalAllocationDonut({
  accounts = [],
  currency = 'USD',
  height = 190,
}) {
  const [activeIndex, setActiveIndex] = useState(null);
  const buckets = {
    PHASE_1: { key: 'PHASE_1', label: 'Phase 1', value: 0, count: 0, color: 'var(--series-1)', badgeTone: 'info' },
    PHASE_2: { key: 'PHASE_2', label: 'Phase 2', value: 0, count: 0, color: 'var(--series-2)', badgeTone: 'info' },
    FUNDED: { key: 'FUNDED', label: 'Funded', value: 0, count: 0, color: 'var(--signal-profit)', badgeTone: 'win' },
    FAILED: { key: 'FAILED', label: 'Failed', value: 0, count: 0, color: 'var(--signal-loss)', badgeTone: 'loss' },
  };

  let activeCapital = 0;
  for (const acc of accounts) {
    const cap = Number(acc.startingBalance ?? 0);
    if (acc.accountStatus === 'FAILED') {
      buckets.FAILED.value += cap;
      buckets.FAILED.count += 1;
    } else if (acc.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED') {
      buckets.FUNDED.value += cap;
      buckets.FUNDED.count += 1;
      activeCapital += cap;
    } else if (acc.currentPhase === 'PHASE_2') {
      buckets.PHASE_2.value += cap;
      buckets.PHASE_2.count += 1;
      activeCapital += cap;
    } else {
      buckets.PHASE_1.value += cap;
      buckets.PHASE_1.count += 1;
      activeCapital += cap;
    }
  }

  const slices = Object.values(buckets).filter((b) => b.value > 0);
  const totalAll = slices.reduce((s, b) => s + b.value, 0);

  if (slices.length === 0 || totalAll <= 0) {
    return (
      <ChartEmptyPlaceholder
        icon="◔"
        text="Launch a prop account to see capital allocation across lifecycle stages."
        isRing
      />
    );
  }

  const enriched = slices.map((s) => ({
    ...s,
    sharePct: ((s.value / totalAll) * 100).toFixed(1),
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
                    { label: 'Capital', value: formatMoney(d.value, currency) },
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
            {activeSlice ? `${activeSlice.sharePct}%` : formatCompactAxisMoney(activeCapital, currency, activeCapital)}
          </strong>
          <span>{activeSlice ? activeSlice.label : 'Active Cap'}</span>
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
 * Vertical lifecycle conversion funnel (Attempts -> Phase 1 Pass -> Phase 2 Pass -> Funded Rate).
 */
export function LifecycleConversionFunnel({ passRateFunnel = {} }) {
  const {
    totalAttempts = 0,
    phase1PassedCount = 0,
    phase1PassRate = 0,
    phase2PassedCount = 0,
    phase2PassRate = 0,
    fundedCount = 0,
    fundedConversionRate = 0,
  } = passRateFunnel || {};

  const stages = [
    {
      key: 'ATTEMPTS',
      label: 'Attempts',
      pct: totalAttempts > 0 ? 100 : 0,
      count: totalAttempts,
      sub: `${totalAttempts} total`,
      color: 'var(--series-1)',
    },
    {
      key: 'P1',
      label: 'P1 Pass',
      pct: phase1PassRate,
      count: phase1PassedCount,
      sub: `${phase1PassRate}%`,
      color: 'var(--signal-profit)',
    },
    {
      key: 'P2',
      label: 'P2 Pass',
      pct: phase2PassRate,
      count: phase2PassedCount,
      sub: `${phase2PassRate}%`,
      color: 'var(--series-2)',
    },
    {
      key: 'FUNDED',
      label: 'Funded',
      pct: fundedConversionRate,
      count: fundedCount,
      sub: `${fundedConversionRate}%`,
      color: 'var(--mod-prop)',
    },
  ];

  return (
    <div className="prop-funnel-grid">
      {stages.map((st) => (
        <div key={st.key} className="prop-funnel-col">
          <span className="mono-num prop-funnel-pct" style={{ color: st.color }}>
            {st.sub}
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
            {st.count}
          </span>
        </div>
      ))}
    </div>
  );
}
