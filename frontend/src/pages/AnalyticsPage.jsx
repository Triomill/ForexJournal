import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Coins,
  Download,
  Flame,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAccounts } from '../context/AccountContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import SymbolIcon from '../components/SymbolIcon.jsx';
import InteractiveEquityCurve from '../components/InteractiveEquityCurve.jsx';
import {
  buildGroupTooltipRows,
  ChartEmptyPlaceholder,
  ConvictionComboRechart,
  DivergingHorizontalBarRechart,
  DivergingVerticalBarRechart,
  DonutDistributionRechart,
  DrawdownAreaRechart,
  MiniWinRateArc,
  TraderEdgeRadarRechart,
} from '../components/analytics/AnalyticsChartsSuite.jsx';
import {
  CHART_PALETTE,
  computeEdgeRadarAxes,
  computeRecoveryFactor,
  formatMoney,
  formatProfitFactor,
  formatR,
} from '../components/analytics/chartUtils.js';
import { SERIES_PALETTE, SESSION_COLOR_MAP } from '../config/chartMotion.js';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'performance', label: 'Performance & Time' },
  { id: 'psychology', label: 'Psychology & What-If' },
  { id: 'edge', label: 'Symbols & Strategies' },
  { id: 'notrade', label: 'No-Trade Days' },
  { id: 'risk', label: 'Accounts & Risk' },
];

const TIMEFRAMES = [
  { id: '7D', label: '7D' },
  { id: '30D', label: '30D' },
  { id: '90D', label: '90D' },
  { id: 'YTD', label: 'YTD' },
  { id: 'ALL', label: 'All' },
];

function computeDateRange(tf) {
  if (tf === 'ALL') return {};
  const now = new Date();
  const endDate = now.toISOString().slice(0, 10);
  if (tf === 'YTD') {
    return { dateFrom: `${now.getUTCFullYear()}-01-01`, dateTo: endDate };
  }
  const days = tf === '7D' ? 7 : tf === '30D' ? 30 : 90;
  const start = new Date(now.getTime() - days * 86400000);
  return { dateFrom: start.toISOString().slice(0, 10), dateTo: endDate };
}

export default function AnalyticsPage() {
  const { accounts } = useAccounts();
  const { user } = useAuth();
  const fallbackCurrency = user?.reportingCurrency || 'USD';

  // Scope: 'ALL' | 'CAT:REAL' | 'CAT:FUNDED' | 'CAT:EVAL' | accountUuid
  const [scopeChoice, setScopeChoice] = useState('ALL');
  const [timeframe, setTimeframe] = useState('ALL');
  const [activeTab, setActiveTab] = useState('overview');
  const [unitMode, setUnitMode] = useState('USD'); // 'USD' | 'R'
  const [ddUnit, setDdUnit] = useState('USD'); // 'USD' | 'PCT' | 'R'
  const [showBenchmark, setShowBenchmark] = useState(true);
  const [sessionChartView, setSessionChartView] = useState('BAR'); // 'BAR' | 'DONUT'

  const [hubData, setHubData] = useState(null);
  const [comparisonData, setComparisonData] = useState([]);
  const [riskAccountId, setRiskAccountId] = useState('');
  const [riskData, setRiskData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  const queryParams = useMemo(() => {
    const range = computeDateRange(timeframe);
    if (scopeChoice === 'ALL') return { ...range };
    if (scopeChoice.startsWith('CAT:')) {
      return { ...range, category: scopeChoice.slice(4) };
    }
    return { ...range, accountId: scopeChoice };
  }, [scopeChoice, timeframe]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    api.analytics
      .hub(queryParams)
      .then((res) => {
        if (!active) return;
        setHubData(res.data || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load analytics data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queryParams]);

  useEffect(() => {
    if (activeTab !== 'risk') return;
    let active = true;
    api.analytics
      .accountsComparison()
      .then((res) => {
        if (!active) return;
        const rows = res.data?.accounts || [];
        setComparisonData(rows);
        if (!riskAccountId && rows.length > 0) {
          const preferred =
            !scopeChoice.startsWith('CAT:') && scopeChoice !== 'ALL'
              ? scopeChoice
              : rows[0].accountId;
          setRiskAccountId(preferred);
        }
      })
      .catch(() => {
        if (active) setComparisonData([]);
      });
    return () => {
      active = false;
    };
  }, [activeTab, scopeChoice, riskAccountId]);

  useEffect(() => {
    if (activeTab !== 'risk' || !riskAccountId) {
      setRiskData(null);
      return;
    }
    let active = true;
    api.analytics
      .risk({ accountId: riskAccountId })
      .then((res) => {
        if (active) setRiskData(res.data || null);
      })
      .catch(() => {
        if (active) setRiskData(null);
      });
    return () => {
      active = false;
    };
  }, [activeTab, riskAccountId]);

  async function handleExportCsv() {
    setExporting(true);
    setError('');
    try {
      const exportFilters = {};
      if (queryParams.accountId) exportFilters.accountId = queryParams.accountId;
      if (queryParams.dateFrom) exportFilters.dateFrom = queryParams.dateFrom;
      if (queryParams.dateTo) exportFilters.dateTo = queryParams.dateTo;
      await api.trades.exportCsv(exportFilters);
    } catch (err) {
      setError(err.message || 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  const overview = hubData?.overview || {};
  const equity = hubData?.equity || { equityCurve: [], drawdownCurve: [], dailyPerformance: [] };
  const psych = hubData?.disciplineAndPsychology || {};
  const edge = hubData?.edgeBreakdowns || {};
  const noTrade = hubData?.noTradeDayIntelligence || {};
  const currency = overview.currency || fallbackCurrency;
  const conflict = Boolean(overview.currencyConflict);

  // Respect currency conflict: switch to R Multiples cleanly
  const effectiveUnit = conflict ? 'R' : unitMode;
  const effectiveDdUnit = conflict ? 'R' : ddUnit;

  // Enrich equityCurve points with derived rMultiple if older backend response omitted it
  const equityPoints = useMemo(() => {
    const pts = equity.equityCurve || [];
    return pts.map((pt, idx) => {
      const prev = idx > 0 ? pts[idx - 1] : null;
      const derivedR =
        pt.rMultiple !== undefined
          ? Number(pt.rMultiple)
          : idx > 0 && prev
            ? Number((Number(pt.cumulativeR ?? 0) - Number(prev.cumulativeR ?? 0)).toFixed(2))
            : 0;
      return {
        ...pt,
        rMultiple: derivedR,
      };
    });
  }, [equity.equityCurve]);

  // Drawdown points (supports $ DD, % DD, or R DD)
  const drawdownPoints = useMemo(() => {
    const ddPts = equity.drawdownCurve || [];
    let peakR = 0;
    return equityPoints.map((pt, idx) => {
      const cumR = Number(pt.cumulativeR ?? 0);
      if (cumR > peakR) peakR = cumR;
      const ddR = peakR > cumR ? Number((-(peakR - cumR)).toFixed(2)) : 0;
      const ddMatch = ddPts[idx] || {};
      return {
        ...pt,
        drawdownAmount: ddMatch.drawdownAmount ?? 0,
        drawdownPercent: ddMatch.drawdownPercent ?? 0,
        drawdownR: ddR,
      };
    });
  }, [equity.drawdownCurve, equityPoints]);

  // Daily P&L Diverging Bars (prefers backend dailyPerformance, falls back to grouping equityPoints)
  const dailyBarItems = useMemo(() => {
    let rows = equity.dailyPerformance || [];
    if (rows.length === 0 && equityPoints.length > 1) {
      const byDate = new Map();
      for (let i = 1; i < equityPoints.length; i += 1) {
        const pt = equityPoints[i];
        const d = pt.tradeDate || pt.label;
        if (!byDate.has(d)) {
          byDate.set(d, { date: d, label: String(d).slice(5), trades: 0, wins: 0, losses: 0, netPnl: 0, totalR: 0 });
        }
        const entry = byDate.get(d);
        entry.trades += 1;
        entry.netPnl += Number(pt.pnl ?? 0);
        entry.totalR += Number(pt.rMultiple ?? 0);
        if ((pt.pnl ?? pt.rMultiple ?? 0) > 0) entry.wins += 1;
        else if ((pt.pnl ?? pt.rMultiple ?? 0) < 0) entry.losses += 1;
      }
      rows = [...byDate.values()].map((r) => ({
        ...r,
        winRate: r.trades > 0 ? Number(((r.wins / r.trades) * 100).toFixed(1)) : 0,
        totalR: Number(r.totalR.toFixed(2)),
        netPnl: conflict ? null : Number(r.netPnl.toFixed(2)),
      }));
    }

    return rows.slice(-28).map((d) => {
      const val = effectiveUnit === 'R' ? Number(d.totalR ?? 0) : Number(d.netPnl ?? 0);
      return {
        key: d.date,
        label: d.label || String(d.date).slice(5),
        value: val,
        tooltipTitle: d.date,
        subtitle: `${d.trades} closed ${d.trades === 1 ? 'trade' : 'trades'}`,
        badge: {
          text: effectiveUnit === 'R' ? formatR(d.totalR) : formatMoney(d.netPnl, currency, { signed: true }),
          tone: val >= 0 ? 'win' : 'loss',
        },
        tooltipRows: [
          {
            label: effectiveUnit === 'R' ? 'Daily R' : 'Daily Net P&L',
            value: effectiveUnit === 'R' ? formatR(d.totalR) : formatMoney(d.netPnl, currency, { signed: true }),
            tone: val >= 0 ? 'text-profit' : 'text-loss',
          },
          {
            label: effectiveUnit === 'R' ? 'Daily Net P&L' : 'Daily R',
            value: effectiveUnit === 'R'
              ? conflict ? 'Multi-CCY' : formatMoney(d.netPnl, currency, { signed: true })
              : formatR(d.totalR),
          },
          { label: 'Win Rate', value: `${d.winRate ?? 0}% (${d.wins ?? 0}W / ${d.losses ?? 0}L)` },
          { label: 'Trades', value: String(d.trades ?? 0) },
        ],
      };
    });
  }, [equity.dailyPerformance, equityPoints, effectiveUnit, currency, conflict]);

  // 6-Axis Radar Score & Recovery Factor
  const radarModel = useMemo(() => computeEdgeRadarAxes(hubData), [hubData]);
  const recoveryFactor = useMemo(() => computeRecoveryFactor(overview), [overview]);

  // Outcome Donut Segments
  const outcomeSegments = useMemo(() => {
    const wins = Number(overview.winningTrades ?? 0);
    const losses = Number(overview.losingTrades ?? 0);
    const be = Number(overview.breakEvenTrades ?? 0);
    const missed = Number(overview.missedTradesCount ?? 0);
    const totalAll = Math.max(1, wins + losses + be + missed);

    return [
      {
        key: 'WIN',
        label: 'Wins',
        value: wins,
        color: '#10b981',
        badgeTone: 'win',
        rightText: `${wins}`,
        subtitle: 'Profitable closed trades',
        tooltipRows: [
          { label: 'Count', value: `${wins} trades` },
          { label: '% Share', value: `${((wins / totalAll) * 100).toFixed(1)}%` },
          {
            label: effectiveUnit === 'R' ? 'Avg Win (R)' : 'Avg Win',
            value: conflict ? 'Multi-CCY' : formatMoney(overview.avgWin ?? 0, currency),
            tone: 'text-profit',
          },
        ],
      },
      {
        key: 'LOSS',
        label: 'Losses',
        value: losses,
        color: '#ef4444',
        badgeTone: 'loss',
        rightText: `${losses}`,
        subtitle: 'Closed losing trades',
        tooltipRows: [
          { label: 'Count', value: `${losses} trades` },
          { label: '% Share', value: `${((losses / totalAll) * 100).toFixed(1)}%` },
          {
            label: 'Avg Loss',
            value: conflict ? 'Multi-CCY' : formatMoney(overview.avgLoss ?? 0, currency),
            tone: 'text-loss',
          },
        ],
      },
      {
        key: 'BE',
        label: 'Break-Even',
        value: be,
        color: '#f59e0b',
        badgeTone: 'neutral',
        rightText: `${be}`,
        subtitle: 'Scratched / flat exits',
        tooltipRows: [
          { label: 'Count', value: `${be} trades` },
          { label: '% Share', value: `${((be / totalAll) * 100).toFixed(1)}%` },
        ],
      },
      {
        key: 'MISSED',
        label: 'Missed',
        value: missed,
        color: '#6366f1',
        badgeTone: 'info',
        rightText: `${missed}`,
        subtitle: 'Valid setups watched (excluded from WR)',
        tooltipRows: [
          { label: 'Count', value: `${missed} setups` },
          { label: '% Share', value: `${((missed / totalAll) * 100).toFixed(1)}%` },
          { label: 'Total P&L / R', value: 'Excluded' },
        ],
      },
    ];
  }, [overview, effectiveUnit, currency, conflict]);

  // Long vs Short Donut Segments
  const directionSegments = useMemo(() => {
    const longRow = edge.byDirection?.LONG || {};
    const shortRow = edge.byDirection?.SHORT || {};
    return [
      {
        key: 'LONG',
        label: 'LONG (BUY)',
        value: Number(longRow.trades ?? 0),
        color: '#2458d3',
        badgeTone: (longRow.totalR ?? 0) >= 0 ? 'win' : 'loss',
        rightText: `${longRow.trades ?? 0} (${longRow.winRate ?? 0}%)`,
        subtitle: 'Long executions',
        tooltipRows: [
          { label: 'Trades', value: String(longRow.trades ?? 0) },
          { label: 'Win Rate %', value: `${longRow.winRate ?? 0}%` },
          {
            label: effectiveUnit === 'R' ? 'Total R' : 'Net P&L',
            value:
              effectiveUnit === 'R'
                ? formatR(longRow.totalR)
                : formatMoney(longRow.netPnl ?? 0, currency, { signed: true }),
            tone: (longRow.netPnl ?? longRow.totalR ?? 0) >= 0 ? 'text-profit' : 'text-loss',
          },
        ],
      },
      {
        key: 'SHORT',
        label: 'SHORT (SELL)',
        value: Number(shortRow.trades ?? 0),
        color: '#c85a17',
        badgeTone: (shortRow.totalR ?? 0) >= 0 ? 'win' : 'loss',
        rightText: `${shortRow.trades ?? 0} (${shortRow.winRate ?? 0}%)`,
        subtitle: 'Short executions',
        tooltipRows: [
          { label: 'Trades', value: String(shortRow.trades ?? 0) },
          { label: 'Win Rate %', value: `${shortRow.winRate ?? 0}%` },
          {
            label: effectiveUnit === 'R' ? 'Total R' : 'Net P&L',
            value:
              effectiveUnit === 'R'
                ? formatR(shortRow.totalR)
                : formatMoney(shortRow.netPnl ?? 0, currency, { signed: true }),
            tone: (shortRow.netPnl ?? shortRow.totalR ?? 0) >= 0 ? 'text-profit' : 'text-loss',
          },
        ],
      },
    ];
  }, [edge.byDirection, effectiveUnit, currency]);

  // Tab 2: Weekday Diverging Bars (Mon–Fri, plus Sat/Sun if active)
  const weekdayBarItems = useMemo(() => {
    const allDays = edge.byWeekday || [];
    const hasWeekendTrades = allDays.some(
      (d) => (d.day === 'Sat' || d.day === 'Sun') && Number(d.trades ?? 0) > 0
    );
    const visible = hasWeekendTrades
      ? allDays
      : allDays.filter((d) => d.day !== 'Sat' && d.day !== 'Sun');

    return visible.map((w) => {
      const val = effectiveUnit === 'R' ? Number(w.totalR ?? 0) : Number(w.netPnl ?? 0);
      return {
        key: w.day,
        label: w.day,
        value: val,
        empty: w.trades === 0,
        tooltipTitle: `${w.day} Performance`,
        subtitle: `${w.trades} closed ${w.trades === 1 ? 'trade' : 'trades'}`,
        badge:
          w.trades > 0
            ? { text: `${w.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' }
            : { text: 'No Trades', tone: 'neutral' },
        tooltipRows: w.trades > 0 ? buildGroupTooltipRows(w, currency, conflict) : [{ label: 'Status', value: 'No trades logged' }],
      };
    });
  }, [edge.byWeekday, effectiveUnit, currency, conflict]);

  // Tab 2: Session Bar & Donut
  const sessionBarItems = useMemo(() => {
    const visible = (edge.bySession || []).filter(
      (s) => s.session !== 'NO_SESSION' || s.trades > 0
    );
    return visible.map((s) => {
      const val = effectiveUnit === 'R' ? Number(s.totalR ?? 0) : Number(s.netPnl ?? 0);
      return {
        key: s.session,
        label: s.label,
        value: val,
        color: SESSION_COLOR_MAP[s.session] || SERIES_PALETTE[0],
        empty: s.trades === 0,
        tooltipTitle: s.label,
        subtitle: `${s.trades} trades`,
        badge:
          s.trades > 0
            ? { text: `${s.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' }
            : { text: 'No Trades', tone: 'neutral' },
        tooltipRows: s.trades > 0 ? buildGroupTooltipRows(s, currency, conflict) : [{ label: 'Status', value: 'No trades logged' }],
      };
    });
  }, [edge.bySession, effectiveUnit, currency, conflict]);

  const sessionDonutSegments = useMemo(() => {
    return (edge.bySession || [])
      .filter((s) => s.trades > 0)
      .map((s) => ({
        key: s.session,
        label: s.label,
        value: Number(s.trades),
        color: SESSION_COLOR_MAP[s.session] || SERIES_PALETTE[0],
        badgeTone: (s.totalR ?? 0) >= 0 ? 'win' : 'loss',
        rightText: `${s.trades} (${s.winRate}%)`,
        subtitle: 'Session breakdown',
        tooltipRows: buildGroupTooltipRows(s, currency, conflict),
      }));
  }, [edge.bySession, currency, conflict]);

  // Tab 3: Rule Discipline Donut + Impact Bar
  const ruleAdherenceSegments = useMemo(() => {
    const f = psych.ruleAdherence?.followedRules || {};
    const b = psych.ruleAdherence?.brokeRules || {};
    return [
      {
        key: 'FOLLOWED',
        label: 'Followed Every Rule',
        value: Number(f.trades ?? 0),
        color: '#10b981',
        badgeTone: 'win',
        rightText: `${f.trades ?? 0}`,
        subtitle: `${f.winRate ?? 0}% Win Rate`,
        tooltipRows: buildGroupTooltipRows(f, currency, conflict),
      },
      {
        key: 'BROKE',
        label: 'Broke a Rule',
        value: Number(b.trades ?? 0),
        color: '#ef4444',
        badgeTone: 'loss',
        rightText: `${b.trades ?? 0}`,
        subtitle: `${b.winRate ?? 0}% Win Rate`,
        tooltipRows: buildGroupTooltipRows(b, currency, conflict),
      },
    ];
  }, [psych.ruleAdherence, currency, conflict]);

  const ruleImpactBarItems = useMemo(() => {
    const f = psych.ruleAdherence?.followedRules || {};
    const b = psych.ruleAdherence?.brokeRules || {};
    return [
      {
        key: 'FOLLOWED',
        label: 'Followed Rules',
        value: effectiveUnit === 'R' ? Number(f.totalR ?? 0) : Number(f.netPnl ?? 0),
        empty: (f.trades ?? 0) === 0,
        tooltipTitle: 'Followed Every Rule',
        subtitle: `${f.trades ?? 0} compliant trades`,
        badge: { text: `${f.winRate ?? 0}% WR`, tone: 'win' },
        tooltipRows: buildGroupTooltipRows(f, currency, conflict),
      },
      {
        key: 'BROKE',
        label: 'Broke a Rule',
        value: effectiveUnit === 'R' ? Number(b.totalR ?? 0) : Number(b.netPnl ?? 0),
        empty: (b.trades ?? 0) === 0,
        tooltipTitle: 'Broke a Rule',
        subtitle: `${b.trades ?? 0} rule-break trades`,
        badge: { text: `${b.winRate ?? 0}% WR`, tone: 'loss' },
        tooltipRows: buildGroupTooltipRows(b, currency, conflict),
      },
    ];
  }, [psych.ruleAdherence, effectiveUnit, currency, conflict]);

  // Tab 3: Emotion Horizontal Diverging Bar Items
  const emotionBarItems = useMemo(() => {
    return (psych.emotionMatrix || []).slice(0, 12).map((row) => {
      const val = effectiveUnit === 'R' ? Number(row.totalR ?? 0) : Number(row.netPnl ?? 0);
      return {
        key: row.emotion,
        label: row.emotion,
        value: val,
        tooltipTitle: `Emotion: ${row.emotion}`,
        subtitle: `${row.trades} logged ${row.trades === 1 ? 'trade' : 'trades'}`,
        badge: { text: `${row.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' },
        tooltipRows: buildGroupTooltipRows(row, currency, conflict),
      };
    });
  }, [psych.emotionMatrix, effectiveUnit, currency, conflict]);

  // Tab 3: Grade Bar Items (S, A, B, C, D, F)
  const gradeBarItems = useMemo(() => {
    return (psych.gradeBreakdown || []).map((g) => {
      const val = effectiveUnit === 'R' ? Number(g.totalR ?? 0) : Number(g.netPnl ?? 0);
      return {
        key: g.grade,
        label: g.grade,
        value: val,
        empty: g.trades === 0,
        tooltipTitle: `Grade ${g.grade}`,
        subtitle: `${g.trades} graded ${g.trades === 1 ? 'trade' : 'trades'}`,
        badge:
          g.trades > 0
            ? { text: `${g.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' }
            : { text: 'No Trades', tone: 'neutral' },
        tooltipRows: g.trades > 0 ? buildGroupTooltipRows(g, currency, conflict) : [{ label: 'Status', value: 'No trades in grade' }],
      };
    });
  }, [psych.gradeBreakdown, effectiveUnit, currency, conflict]);

  // Tab 3: Conviction Combo Items
  const convictionComboItems = useMemo(() => {
    return (psych.convictionBuckets || []).map((b) => {
      const val = effectiveUnit === 'R' ? Number(b.totalR ?? 0) : Number(b.netPnl ?? 0);
      const shortLbl =
        b.key === 'LOW'
          ? '0–39 Gut Feel'
          : b.key === 'MODERATE'
            ? '40–69 Decent'
            : '70–100 High Conv.';
      return {
        key: b.key,
        label: shortLbl,
        value: val,
        winRate: Number(b.winRate ?? 0),
        empty: b.trades === 0,
        tooltipTitle: b.label,
        subtitle: `${b.trades} closed ${b.trades === 1 ? 'trade' : 'trades'}`,
        badge:
          b.trades > 0
            ? { text: `${b.winRate}% WR`, tone: b.winRate >= 50 ? 'win' : 'loss' }
            : { text: 'No Trades', tone: 'neutral' },
        tooltipRows: b.trades > 0 ? buildGroupTooltipRows(b, currency, conflict) : [{ label: 'Status', value: 'No trades in bucket' }],
      };
    });
  }, [psych.convictionBuckets, effectiveUnit, currency, conflict]);

  // Tab 4: Symbols Horizontal Diverging Bars + Volume Donut
  const symbolBarItems = useMemo(() => {
    return (edge.bySymbol || []).slice(0, 10).map((row) => {
      const val = effectiveUnit === 'R' ? Number(row.totalR ?? 0) : Number(row.netPnl ?? 0);
      return {
        key: row.symbol,
        label: row.symbol,
        value: val,
        tooltipTitle: row.symbol,
        subtitle: `${row.trades} closed trades`,
        badge: { text: `${row.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' },
        tooltipRows: buildGroupTooltipRows(row, currency, conflict),
      };
    });
  }, [edge.bySymbol, effectiveUnit, currency, conflict]);

  const symbolDonutSegments = useMemo(() => {
    const rows = [...(edge.bySymbol || [])].sort((a, b) => b.trades - a.trades);
    const top = rows.slice(0, 6);
    const rest = rows.slice(6);
    const segs = top.map((row, idx) => ({
      key: row.symbol,
      label: row.symbol,
      value: Number(row.trades),
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      badgeTone: (row.totalR ?? 0) >= 0 ? 'win' : 'loss',
      rightText: `${row.trades}`,
      subtitle: `${row.winRate}% WR`,
      tooltipRows: buildGroupTooltipRows(row, currency, conflict),
    }));
    if (rest.length > 0) {
      const otherTrades = rest.reduce((s, r) => s + r.trades, 0);
      const otherR = rest.reduce((s, r) => s + Number(r.totalR ?? 0), 0);
      segs.push({
        key: 'OTHER',
        label: `Other (${rest.length})`,
        value: otherTrades,
        color: '#64748b',
        badgeTone: otherR >= 0 ? 'win' : 'loss',
        rightText: `${otherTrades}`,
        subtitle: 'Remaining symbols',
        tooltipRows: [
          { label: 'Trades', value: String(otherTrades) },
          { label: 'Total R', value: formatR(otherR), tone: otherR >= 0 ? 'text-profit' : 'text-loss' },
        ],
      });
    }
    return segs;
  }, [edge.bySymbol, currency, conflict]);

  // Tab 4: Strategy Comparison Bars
  const strategyBarItems = useMemo(() => {
    return (edge.byStrategy || []).map((row, idx) => {
      const val = effectiveUnit === 'R' ? Number(row.totalR ?? 0) : Number(row.netPnl ?? 0);
      return {
        key: row.strategyId || row.strategyName,
        label: row.strategyName.length > 16 ? `${row.strategyName.slice(0, 15)}…` : row.strategyName,
        value: val,
        color: val >= 0 ? SERIES_PALETTE[idx % SERIES_PALETTE.length] : 'var(--signal-loss)',
        tooltipTitle: row.strategyName,
        subtitle: `${row.trades} closed trades`,
        badge: { text: `${row.winRate}% WR`, tone: val >= 0 ? 'win' : 'loss' },
        tooltipRows: buildGroupTooltipRows(row, currency, conflict),
      };
    });
  }, [edge.byStrategy, effectiveUnit, currency, conflict]);

  // Tab 5: No-Trade Days Sit-Out Donut + Reasons Horizontal Bars
  const noTradeAssessmentSegments = useMemo(() => {
    const ab = noTrade.assessmentBreakdown || {};
    const total = Math.max(
      1,
      (ab.discipline ?? 0) + (ab.avoidance ?? 0) + (ab.marketClosed ?? 0) + (ab.unspecified ?? 0)
    );
    return [
      {
        key: 'DISCIPLINE',
        label: 'Disciplined',
        value: Number(ab.discipline ?? 0),
        color: '#10b981',
        badgeTone: 'win',
        rightText: `${ab.discipline ?? 0}d`,
        subtitle: 'Patience & rule adherence',
        tooltipRows: [
          { label: 'Days', value: String(ab.discipline ?? 0) },
          { label: '% Share', value: `${(((ab.discipline ?? 0) / total) * 100).toFixed(1)}%`, tone: 'text-profit' },
        ],
      },
      {
        key: 'AVOIDANCE',
        label: 'Avoidance',
        value: Number(ab.avoidance ?? 0),
        color: '#ef4444',
        badgeTone: 'loss',
        rightText: `${ab.avoidance ?? 0}d`,
        subtitle: 'Hesitation or fear',
        tooltipRows: [
          { label: 'Days', value: String(ab.avoidance ?? 0) },
          { label: '% Share', value: `${(((ab.avoidance ?? 0) / total) * 100).toFixed(1)}%`, tone: 'text-loss' },
        ],
      },
      {
        key: 'CLOSED',
        label: 'Market Closed',
        value: Number(ab.marketClosed ?? 0),
        color: '#6366f1',
        badgeTone: 'info',
        rightText: `${ab.marketClosed ?? 0}d`,
        subtitle: 'Holidays & closures',
        tooltipRows: [
          { label: 'Days', value: String(ab.marketClosed ?? 0) },
          { label: '% Share', value: `${(((ab.marketClosed ?? 0) / total) * 100).toFixed(1)}%` },
        ],
      },
      {
        key: 'UNSPECIFIED',
        label: 'Unspecified',
        value: Number(ab.unspecified ?? 0),
        color: '#64748b',
        badgeTone: 'neutral',
        rightText: `${ab.unspecified ?? 0}d`,
        subtitle: 'Untagged sit-out days',
        tooltipRows: [
          { label: 'Days', value: String(ab.unspecified ?? 0) },
          { label: '% Share', value: `${(((ab.unspecified ?? 0) / total) * 100).toFixed(1)}%` },
        ],
      },
    ];
  }, [noTrade.assessmentBreakdown]);

  const noTradeReasonItems = useMemo(() => {
    return (noTrade.reasonsBreakdown || []).map((item) => ({
      key: item.reason,
      label: item.reason.length > 20 ? `${item.reason.slice(0, 19)}…` : item.reason,
      value: Number(item.percent ?? 0),
      tooltipTitle: item.reason,
      subtitle: 'No-trade day reason',
      badge: { text: `${item.percent}%`, tone: 'info' },
      tooltipRows: [
        { label: 'Days Logged', value: `${item.count} ${item.count === 1 ? 'day' : 'days'}` },
        { label: '% of No-Trade Days', value: `${item.percent}%` },
      ],
    }));
  }, [noTrade.reasonsBreakdown]);

  const netPrimaryVal =
    effectiveUnit === 'R'
      ? formatR(overview.totalR)
      : formatMoney(overview.netProfitLoss ?? 0, currency, {
          signed: (overview.netProfitLoss ?? 0) !== 0,
        });
  const netIsPos =
    effectiveUnit === 'R' ? (overview.totalR ?? 0) >= 0 : (overview.netProfitLoss ?? 0) >= 0;

  const startingBalNum = Number(overview.startingBalance ?? 0);
  const currentBalNum = Number(overview.currentBalance ?? startingBalNum);
  const netDollarNum = Number(overview.netProfitLoss ?? 0);
  const netChangePct = startingBalNum > 0 ? (netDollarNum / startingBalNum) * 100 : 0;
  const netChangePctLabel = `${netChangePct > 0 ? '+' : ''}${netChangePct.toFixed(2)}%`;

  return (
    <div className="dash-cockpit">
      {/* Diagnostic Masthead */}
      <header className="fx-module-banner is-analytics fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-analytics)' }}>
            Truth &amp; Edge Diagnostics
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Edge, Psychology &amp; Drawdown Lab
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Multi-axis execution telemetry across currency or R-multiples, behavioral habit
            attribution, and cross-account risk comparison.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="tag tag-info mono-num">
            Edge Score: <strong>{radarModel.compositeScore}/100</strong> ({radarModel.tierLabel})
          </div>
          <div className="tag mono-num">
            {overview.totalClosedTrades ?? 0} Closed Trades
          </div>
        </div>
      </header>

      {/* Control & Filter Bar */}
      <section className="ledger-filter-bar" aria-label="Analytics controls">
        <div className="ledger-filter-group">
          <select
            className="desk-select"
            aria-label="Select account or category scope"
            value={scopeChoice}
            onChange={(e) => setScopeChoice(e.target.value)}
          >
            <option value="ALL">All Accounts</option>
            <option value="CAT:REAL">Real / Personal Accounts</option>
            <option value="CAT:FUNDED">Funded Prop Accounts</option>
            <option value="CAT:EVAL">Evaluation Accounts</option>
            {accounts.length > 0 && (
              <optgroup label="Individual Accounts">
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <div className="seg-control" role="tablist" aria-label="Analytics sections">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`seg-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ledger-filter-group">
          <div className="seg-control" role="group" aria-label="Unit mode toggle">
            <button
              type="button"
              disabled={conflict}
              className={`seg-btn ${effectiveUnit === 'USD' ? 'active' : ''}`}
              onClick={() => setUnitMode('USD')}
              title={conflict ? 'Filter to a single currency to view $ Dollars' : 'Show metrics in currency'}
            >
              {currency}
            </button>
            <button
              type="button"
              className={`seg-btn ${effectiveUnit === 'R' ? 'active' : ''}`}
              onClick={() => setUnitMode('R')}
            >
              R-Mult
            </button>
          </div>

          <div className="seg-control" role="tablist" aria-label="Timeframe filter">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                role="tab"
                aria-selected={timeframe === tf.id}
                className={`seg-btn ${timeframe === tf.id ? 'active' : ''}`}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={exporting}
            onClick={handleExportCsv}
          >
            <Download size={14} aria-hidden="true" />
            <span>{exporting ? 'Exporting…' : 'CSV'}</span>
          </button>
        </div>
      </section>

      {error && <div className="desk-alert error">{error}</div>}

      {conflict && (
        <div className="desk-alert warning">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Selected accounts mix multiple currencies. Dollar totals are hidden to preserve
            precision — charts automatically switch to R Multiples.
          </span>
        </div>
      )}

      {loading && !hubData ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Computing institutional Truth &amp; Edge analytics…</div>
        </div>
      ) : (
        <>
          {/* ================= TAB 1: OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <>
              {/* Unified Primary Performance Strip */}
              <section className="metric-strip cols-4" aria-label="Primary analytics metrics">
                <div className="metric-cell">
                  <span className="metric-label">
                    {effectiveUnit === 'R' ? 'Total R' : 'Net P&L / Total R'}
                  </span>
                  <strong
                    className={`metric-value ${
                      (overview.totalClosedTrades ?? 0) === 0
                        ? ''
                        : netIsPos
                          ? 'tone-pos'
                          : 'tone-neg'
                    }`}
                  >
                    {netPrimaryVal}
                  </strong>
                  <span className="metric-sub mono-num">
                    {conflict
                      ? `${overview.totalClosedTrades ?? 0} closed trades`
                      : effectiveUnit === 'R'
                        ? `${formatMoney(overview.netProfitLoss ?? 0, currency, { signed: true })} · ${overview.totalClosedTrades ?? 0} trades`
                        : `${formatR(overview.totalR)} · ${overview.totalClosedTrades ?? 0} closed`}
                  </span>
                </div>

                <div className="metric-cell">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <span className="metric-label">Win Rate</span>
                      <div className="metric-value">{overview.winRate ?? 0}%</div>
                      <span className="metric-sub mono-num">
                        {overview.winningTrades ?? 0}W / {overview.losingTrades ?? 0}L /{' '}
                        {overview.breakEvenTrades ?? 0}BE
                      </span>
                    </div>
                    <MiniWinRateArc winRate={overview.winRate ?? 0} />
                  </div>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Profit Factor</span>
                  <strong className="metric-value">
                    {formatProfitFactor(
                      overview.profitFactor,
                      overview.profitFactorStatus,
                      overview.totalClosedTrades
                    )}
                  </strong>
                  <span className="metric-sub mono-num">
                    Best: {conflict ? '—' : formatMoney(overview.bestTrade, currency, { signed: true })}
                  </span>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Expectancy</span>
                  <strong
                    className={`metric-value ${
                      (overview.expectancyR ?? 0) > 0
                        ? 'tone-pos'
                        : (overview.expectancyR ?? 0) < 0
                          ? 'tone-neg'
                          : ''
                    }`}
                  >
                    {effectiveUnit === 'R'
                      ? `${formatR(overview.expectancyR)}`
                      : conflict
                        ? formatR(overview.expectancyR)
                        : `${formatMoney(overview.expectancyDollar ?? 0, currency, { signed: true })}`}
                  </strong>
                  <span className="metric-sub mono-num">
                    {effectiveUnit === 'R'
                      ? conflict
                        ? 'Per closed trade'
                        : `${formatMoney(overview.expectancyDollar ?? 0, currency, { signed: true })} / trade`
                      : `${formatR(overview.expectancyR)} / trade`}
                  </span>
                </div>
              </section>

              {/* Secondary Execution & Risk Strip */}
              <section className="metric-strip cols-4" aria-label="Secondary execution metrics">
                <div className="metric-cell">
                  <span className="metric-label">Avg Win / Avg Loss</span>
                  <strong className="metric-value" style={{ fontSize: '1rem' }}>
                    {conflict
                      ? 'Multi-CCY'
                      : `${formatMoney(overview.avgWin ?? 0, currency)} / ${formatMoney(overview.avgLoss ?? 0, currency)}`}
                  </strong>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Max Drawdown</span>
                  <strong className="metric-value tone-neg" style={{ fontSize: '1rem' }}>
                    {conflict
                      ? `${drawdownPoints.reduce((m, p) => Math.min(m, p.drawdownR ?? 0), 0).toFixed(2)}R`
                      : `-${formatMoney(overview.maxDrawdownAmount ?? 0, currency)} (${overview.maxDrawdownPercent ?? 0}%)`}
                  </strong>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Recovery Factor</span>
                  <strong className="metric-value" style={{ fontSize: '1rem' }}>
                    {recoveryFactor.label}
                  </strong>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Best / Current Streak</span>
                  <strong className="metric-value" style={{ fontSize: '1rem' }}>
                    {overview.maxWinStreak ?? 0}W max ·{' '}
                    {(overview.currentStreak ?? 0) > 0
                      ? `+${overview.currentStreak}W`
                      : (overview.currentStreak ?? 0) < 0
                        ? `${overview.currentStreak}L`
                        : '0'}
                  </strong>
                </div>
              </section>

              {/* Full-Width Interactive Cumulative Equity Curve */}
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Interactive Cumulative Equity Curve</div>
                    <div className="panel-subtitle">
                      {effectiveUnit === 'R'
                        ? 'Cumulative R-multiple progression with live crosshair'
                        : 'Cumulative account equity with crosshair cursor & trade attribution'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {effectiveUnit === 'R' || conflict ? (
                      <span className={`tag mono-num ${netIsPos ? 'tag-profit' : 'tag-loss'}`}>
                        {formatR(overview.totalR ?? 0)} · {formatR(overview.expectancyR ?? 0)} / trade
                      </span>
                    ) : (
                      <span className={`tag mono-num ${netDollarNum >= 0 ? 'tag-profit' : 'tag-loss'}`}>
                        {formatMoney(currentBalNum, currency)} ·{' '}
                        {formatMoney(netDollarNum, currency, { signed: netDollarNum !== 0 })} ({netChangePctLabel})
                      </span>
                    )}
                  </div>
                </div>

                <div className="panel-pad">
                  <InteractiveEquityCurve
                    points={equityPoints}
                    unitMode={effectiveUnit}
                    currency={currency}
                    startingBalance={overview.startingBalance ?? 0}
                    isPositive={netIsPos}
                    height={340}
                  />
                </div>
              </section>

              {/* Balanced 2x2 Diagnostic Grid */}
              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Trader Edge Score</div>
                      <div className="panel-subtitle">6-axis composite spider web</div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${showBenchmark ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setShowBenchmark((v) => !v)}
                    >
                      Target
                    </button>
                  </div>
                  <div className="panel-pad">
                    <TraderEdgeRadarRechart
                      radarModel={radarModel}
                      showBenchmark={showBenchmark}
                      height={275}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Trade Outcomes</div>
                      <div className="panel-subtitle">Wins, losses, break-even &amp; missed</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DonutDistributionRechart
                      segments={outcomeSegments}
                      centerValue={`${overview.winRate ?? 0}%`}
                      centerLabel="Win Rate"
                      emptyText="Close trades to inspect outcome distribution."
                      height={220}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Long vs. Short</div>
                      <div className="panel-subtitle">Directional execution share</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DonutDistributionRechart
                      segments={directionSegments}
                      centerValue={`${(edge.byDirection?.LONG?.trades ?? 0) + (edge.byDirection?.SHORT?.trades ?? 0)}`}
                      centerLabel="Closed"
                      emptyText="Log Long or Short trades to compare bias."
                      height={220}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Daily P&amp;L Diverging Bars</div>
                      <div className="panel-subtitle">
                        Daily {effectiveUnit === 'R' ? 'R-multiple' : currency} attribution
                      </div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingVerticalBarRechart
                      items={dailyBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="Log closed trades to see daily P&L bars."
                      height={260}
                    />
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ================= TAB 2: PERFORMANCE CHARTS ================= */}
          {activeTab === 'performance' && (
            <>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Drawdown Underwater Curve</div>
                    <div className="panel-subtitle">
                      Negative equity excursion below high-water mark
                    </div>
                  </div>
                  <div className="seg-control" role="group" aria-label="Drawdown unit">
                    <button
                      type="button"
                      disabled={conflict}
                      className={`seg-btn ${effectiveDdUnit === 'USD' ? 'active' : ''}`}
                      onClick={() => setDdUnit('USD')}
                    >
                      $ DD
                    </button>
                    <button
                      type="button"
                      disabled={conflict}
                      className={`seg-btn ${effectiveDdUnit === 'PCT' ? 'active' : ''}`}
                      onClick={() => setDdUnit('PCT')}
                    >
                      % DD
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${effectiveDdUnit === 'R' ? 'active' : ''}`}
                      onClick={() => setDdUnit('R')}
                    >
                      R DD
                    </button>
                  </div>
                </div>
                <div className="panel-pad">
                  <DrawdownAreaRechart
                    points={drawdownPoints}
                    unitMode={effectiveDdUnit}
                    currency={currency}
                    height={275}
                  />
                </div>
              </section>

              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Performance by Weekday</div>
                      <div className="panel-subtitle">Winning vs. losing days</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {edge.bestWeekday && (
                        <span className="tag tag-profit">
                          <Trophy size={11} />
                          <span>Best: {edge.bestWeekday.day}</span>
                        </span>
                      )}
                      {edge.worstWeekday && (
                        <span className="tag tag-loss">
                          <AlertTriangle size={11} />
                          <span>Worst: {edge.worstWeekday.day}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingVerticalBarRechart
                      items={weekdayBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="Close trades to analyze weekday performance."
                      height={250}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Performance by Trading Session</div>
                      <div className="panel-subtitle">NY AM, NY PM, London &amp; Asia</div>
                    </div>
                    <div className="seg-control">
                      <button
                        type="button"
                        className={`seg-btn ${sessionChartView === 'BAR' ? 'active' : ''}`}
                        onClick={() => setSessionChartView('BAR')}
                      >
                        Bars
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${sessionChartView === 'DONUT' ? 'active' : ''}`}
                        onClick={() => setSessionChartView('DONUT')}
                      >
                        Donut
                      </button>
                    </div>
                  </div>
                  <div className="panel-pad">
                    {sessionChartView === 'BAR' ? (
                      <DivergingVerticalBarRechart
                        items={sessionBarItems}
                        unitMode={effectiveUnit}
                        currency={currency}
                        emptyText="Tag sessions on your trades to compare killzones."
                        height={250}
                      />
                    ) : (
                      <DonutDistributionRechart
                        segments={sessionDonutSegments}
                        centerValue={`${overview.totalClosedTrades ?? 0}`}
                        centerLabel="Trades"
                        emptyText="Tag sessions on your trades to visualize session share."
                      />
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ================= TAB 3: PSYCHOLOGY & DISCIPLINE ================= */}
          {activeTab === 'psychology' && (
            <>
              {/* What-If Discipline Evaluator (TraderSync + Edgewonk inspired) */}
              {(() => {
                const followed = psych.ruleAdherence?.followedRules || {};
                const broke = psych.ruleAdherence?.brokeRules || {};
                const costliest = psych.costliestHabit || null;
                const brokeNet = Number(broke.netPnl ?? 0);
                const brokeR = Number(broke.totalR ?? 0);
                const currentNet = Number(overview.netProfitLoss ?? 0);
                const currentR = Number(overview.totalR ?? 0);
                const ifOnlyPlanNet = currentNet - brokeNet;
                const ifOnlyPlanR = currentR - brokeR;

                return (
                  <section className="fx-zone-editorial" style={{ padding: '18px 20px' }} aria-label="What-If Discipline Evaluator">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
                      <div>
                        <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                          What-If Discipline Evaluator
                        </span>
                        <h3 style={{ fontSize: '1.05rem', marginTop: 3 }}>
                          Counterfactual P&amp;L Without Rule Breaks
                        </h3>
                        <p className="muted" style={{ fontSize: '0.8rem', marginTop: 2 }}>
                          Isolates the exact opportunity cost of {broke.trades ?? 0} non-compliant
                          trade(s) compared against {followed.trades ?? 0} plan-compliant executions.
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                        <div>
                          <span className="label-kicker">Actual Result</span>
                          <div className={`mono-num ${currentR >= 0 ? 'tone-pos' : 'tone-neg'}`} style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                            {effectiveUnit === 'R' || conflict
                              ? formatR(currentR)
                              : formatMoney(currentNet, currency, { signed: true })}
                          </div>
                        </div>
                        <div>
                          <span className="label-kicker">If Only Followed-Plan</span>
                          <div className={`mono-num ${ifOnlyPlanR >= 0 ? 'tone-pos' : 'tone-neg'}`} style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                            {effectiveUnit === 'R' || conflict
                              ? formatR(ifOnlyPlanR)
                              : formatMoney(ifOnlyPlanNet, currency, { signed: true })}
                          </div>
                        </div>
                        {costliest && (
                          <div>
                            <span className="label-kicker">Top Leak ({costliest.habit})</span>
                            <div className="mono-num tone-neg" style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                              {effectiveUnit === 'R' || conflict
                                ? formatR(costliest.totalR)
                                : formatMoney(costliest.netPnl ?? 0, currency, { signed: true })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>
                );
              })()}

              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Rule Discipline Donut &amp; Impact</div>
                      <div className="panel-subtitle">
                        Followed Every Rule vs. Broke a Rule ({psych.ruleAdherence?.ruleComplianceRate ?? 100}% compliance)
                      </div>
                    </div>
                  </div>
                  <div className="panel-pad an-split-subgrid">
                    <DonutDistributionRechart
                      segments={ruleAdherenceSegments}
                      centerValue={`${psych.ruleAdherence?.ruleComplianceRate ?? 100}%`}
                      centerLabel="Discipline"
                      emptyText="Close trades to measure rule compliance."
                      height={195}
                    />
                    <DivergingVerticalBarRechart
                      items={ruleImpactBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="No rule adherence data yet."
                      height={210}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Costliest Habit &amp; Emotion Spectrum</div>
                      <div className="panel-subtitle">
                        Emotional states generating alpha vs. capital leakage
                      </div>
                    </div>
                    {psych.costliestHabit ? (
                      <span className="tag tag-loss">
                        <Flame size={11} />
                        <span>
                          #1 Costliest: {psych.costliestHabit.habit} (
                          {effectiveUnit === 'R'
                            ? formatR(psych.costliestHabit.totalR)
                            : formatMoney(psych.costliestHabit.netPnl ?? 0, currency, { signed: true })}
                          )
                        </span>
                      </span>
                    ) : (
                      <span className="tag tag-profit">
                        <CheckCircle2 size={11} />
                        <span>No Costly Habit</span>
                      </span>
                    )}
                  </div>
                  <div className="panel-pad">
                    <DivergingHorizontalBarRechart
                      items={emotionBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="Log emotions when recording trades to map emotional edge."
                      height={235}
                    />
                  </div>
                </section>
              </div>

              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Trade Grade (S → F) Performance</div>
                      <div className="panel-subtitle">Setup quality grade vs. realized returns</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingVerticalBarRechart
                      items={gradeBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="Grade trades S–F to see returns by setup quality."
                      height={240}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Conviction Going In vs. Win Rate</div>
                      <div className="panel-subtitle">
                        0–39 Gut Feel · 40–69 Decent · 70–100 High Conviction
                      </div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <ConvictionComboRechart
                      items={convictionComboItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      height={240}
                    />
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ================= TAB 4: SYMBOLS & STRATEGIES ================= */}
          {activeTab === 'edge' && (
            <>
              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Top Symbols P&amp;L</div>
                      <div className="panel-subtitle">Horizontal diverging attribution by pair</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingHorizontalBarRechart
                      items={symbolBarItems}
                      unitMode={effectiveUnit}
                      currency={currency}
                      emptyText="Close trades to rank symbol performance."
                      height={250}
                    />
                  </div>
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Trade Volume by Symbol</div>
                      <div className="panel-subtitle">Share of closed trades per pair</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DonutDistributionRechart
                      segments={symbolDonutSegments}
                      centerValue={`${(edge.bySymbol || []).length}`}
                      centerLabel="Symbols"
                      emptyText="No closed trades recorded in this scope yet."
                    />
                  </div>
                </section>
              </div>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Interactive Strategy Comparison</div>
                    <div className="panel-subtitle">
                      Playbook net performance in {effectiveUnit === 'R' ? 'R Multiples' : currency}
                    </div>
                  </div>
                </div>
                <div className="panel-pad">
                  <DivergingVerticalBarRechart
                    items={strategyBarItems}
                    unitMode={effectiveUnit}
                    currency={currency}
                    emptyText="Link strategies to your trades to compare playbooks visually."
                    height={235}
                  />
                </div>
              </section>

              <div className="diag-grid-2">
                <section className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Symbol Leaderboard</span>
                    <span className="tag">{(edge.bySymbol || []).length}</span>
                  </div>
                  {(edge.bySymbol || []).length === 0 ? (
                    <div className="panel-pad">
                      <ChartEmptyPlaceholder
                        icon={<Coins size={14} />}
                        text="No closed trades recorded in this scope yet."
                      />
                    </div>
                  ) : (
                    <div className="ledger-wrap">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th>Symbol</th>
                            <th className="num">Trades</th>
                            <th>Win Rate</th>
                            <th className="num">PF</th>
                            <th className="num">Total R</th>
                            <th className="num">Net P&amp;L</th>
                          </tr>
                        </thead>
                        <tbody>
                          {edge.bySymbol.map((row) => (
                            <tr key={row.symbol}>
                              <td>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                  <SymbolIcon symbol={row.symbol} size={18} />
                                  <strong className="mono-num">{row.symbol}</strong>
                                </span>
                              </td>
                              <td className="num mono-num">{row.trades}</td>
                              <td style={{ minWidth: 110 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <div className="meter-track" style={{ flex: 1 }}>
                                    <div
                                      className={`meter-fill ${row.winRate < 50 ? 'danger' : ''}`}
                                      style={{ width: `${Math.max(4, row.winRate)}%` }}
                                    />
                                  </div>
                                  <span className="mono-num" style={{ fontSize: '0.75rem' }}>
                                    {row.winRate}%
                                  </span>
                                </div>
                              </td>
                              <td className="num mono-num">
                                {formatProfitFactor(row.profitFactor, row.profitFactorStatus, row.trades)}
                              </td>
                              <td
                                className={`num mono-num ${
                                  row.totalR > 0 ? 'tone-pos' : row.totalR < 0 ? 'tone-neg' : ''
                                }`}
                              >
                                {formatR(row.totalR)}
                              </td>
                              <td
                                className={`num mono-num ${
                                  (row.netPnl ?? 0) > 0
                                    ? 'tone-pos'
                                    : (row.netPnl ?? 0) < 0
                                      ? 'tone-neg'
                                      : ''
                                }`}
                                style={{ fontWeight: 600 }}
                              >
                                {conflict ? '—' : formatMoney(row.netPnl ?? 0, currency, { signed: true })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Strategy / Playbook Comparison</span>
                    <span className="tag">{(edge.byStrategy || []).length}</span>
                  </div>
                  {(edge.byStrategy || []).length === 0 ? (
                    <div className="panel-pad">
                      <ChartEmptyPlaceholder
                        icon={<BookOpen size={14} />}
                        text="Link strategies to your trades to compare playbook performance side-by-side."
                      />
                    </div>
                  ) : (
                    <div className="ledger-wrap">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th>Strategy</th>
                            <th className="num">Trades</th>
                            <th className="num">Win Rate</th>
                            <th className="num">PF</th>
                            <th className="num">Total R</th>
                            <th className="num">Net P&amp;L</th>
                          </tr>
                        </thead>
                        <tbody>
                          {edge.byStrategy.map((row) => (
                            <tr key={row.strategyId || row.strategyName}>
                              <td>
                                <strong>{row.strategyName}</strong>
                              </td>
                              <td className="num mono-num">{row.trades}</td>
                              <td className="num mono-num">{row.winRate}%</td>
                              <td className="num mono-num">
                                {formatProfitFactor(row.profitFactor, row.profitFactorStatus, row.trades)}
                              </td>
                              <td
                                className={`num mono-num ${
                                  row.totalR > 0 ? 'tone-pos' : row.totalR < 0 ? 'tone-neg' : ''
                                }`}
                              >
                                {formatR(row.totalR)}
                              </td>
                              <td
                                className={`num mono-num ${
                                  (row.netPnl ?? 0) > 0
                                    ? 'tone-pos'
                                    : (row.netPnl ?? 0) < 0
                                      ? 'tone-neg'
                                      : ''
                                }`}
                                style={{ fontWeight: 600 }}
                              >
                                {conflict ? '—' : formatMoney(row.netPnl ?? 0, currency, { signed: true })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* ================= TAB 5: NO-TRADE DAYS ================= */}
          {activeTab === 'notrade' && (
            <div className="diag-grid-2">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Sit-Out Quality Donut</div>
                    <div className="panel-subtitle">
                      Disciplined vs. Avoidance vs. Market Closed ({noTrade.totalNoTradeDays ?? 0} days)
                    </div>
                  </div>
                </div>
                <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="inspector-hero">
                    <div>
                      <span className="label-kicker">Day After Sitting Out Avg P&amp;L</span>
                      <div
                        className={`mono-num ${
                          (noTrade.dayAfterSittingOutAvgPnl ?? 0) > 0
                            ? 'tone-pos'
                            : (noTrade.dayAfterSittingOutAvgPnl ?? 0) < 0
                              ? 'tone-neg'
                              : ''
                        }`}
                        style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 2 }}
                      >
                        {noTrade.dayAfterSittingOutAvgPnl === null || conflict
                          ? '—'
                          : formatMoney(noTrade.dayAfterSittingOutAvgPnl, currency, { signed: true })}
                      </div>
                    </div>
                    <span className="muted" style={{ fontSize: '0.78rem', alignSelf: 'flex-end' }}>
                      Across {noTrade.dayAfterSittingOutDays ?? 0} next sessions
                    </span>
                  </div>

                  <DonutDistributionRechart
                    segments={noTradeAssessmentSegments}
                    centerValue={`${noTrade.totalNoTradeDays ?? 0}`}
                    centerLabel="Sit-Outs"
                    emptyText="Log no-trade days in your Daily Journal to visualize sit-out quality."
                  />
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Why You Didn&apos;t Trade</div>
                    <div className="panel-subtitle">
                      Ranked no-trade day reasons (% of sit-out days)
                    </div>
                  </div>
                </div>
                <div className="panel-pad">
                  <DivergingHorizontalBarRechart
                    items={noTradeReasonItems}
                    neutralPositive
                    emptyText="No-trade day reasons recorded in your Daily Journal will rank here automatically."
                    height={280}
                  />
                </div>
              </section>
            </div>
          )}

          {/* ================= TAB 6: ACCOUNTS COMPARISON & RISK ================= */}
          {activeTab === 'risk' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <section className="panel" aria-label="Account comparison table">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Cross-Account Performance Comparison</div>
                    <div className="panel-subtitle">
                      Side-by-side accuracy, expectancy, profit factor, and drawdown across all books
                    </div>
                  </div>
                  <span className="tag">{comparisonData.length} accounts</span>
                </div>
                {comparisonData.length === 0 ? (
                  <div className="desk-empty">
                    <div className="desk-empty-desc">No accounts available for comparison yet.</div>
                  </div>
                ) : (
                  <div className="ledger-wrap">
                    <table className="ledger-table">
                      <thead>
                        <tr>
                          <th>Account</th>
                          <th>Type</th>
                          <th className="num">Closed</th>
                          <th className="num">Win Rate</th>
                          <th className="num">PF</th>
                          <th className="num">Max DD</th>
                          <th className="num">Net P/L</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparisonData.map((row) => (
                          <tr
                            key={row.accountId}
                            className={`ledger-row ${riskAccountId === row.accountId ? 'active' : ''}`}
                            onClick={() => setRiskAccountId(row.accountId)}
                          >
                            <td><strong>{row.accountName}</strong></td>
                            <td><span className="tag">{row.accountType}</span></td>
                            <td className="num mono-num">{row.totalClosedTrades ?? 0}</td>
                            <td className="num mono-num">
                              {row.winRate !== null && row.winRate !== undefined ? `${row.winRate}%` : '—'}
                            </td>
                            <td className="num mono-num">
                              {formatProfitFactor(row.profitFactor, row.profitFactorStatus, row.totalClosedTrades)}
                            </td>
                            <td className="num mono-num tone-neg">
                              -{formatMoney(row.maxDrawdownAmount ?? 0, row.currency)} ({row.maxDrawdownPercent ?? 0}%)
                            </td>
                            <td
                              className={`num mono-num ${
                                Number(row.netProfitLoss ?? 0) > 0
                                  ? 'tone-pos'
                                  : Number(row.netProfitLoss ?? 0) < 0
                                    ? 'tone-neg'
                                    : ''
                              }`}
                              style={{ fontWeight: 600 }}
                            >
                              {formatMoney(row.netProfitLoss ?? 0, row.currency, { signed: true })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="diag-grid-2">
                <section className="panel panel-pad">
                  <div style={{ marginBottom: 10 }}>
                    <div className="panel-title">Account Max Drawdown Depth (%)</div>
                    <div className="panel-subtitle">Peak-to-trough drawdown across active books</div>
                  </div>
                  <DivergingHorizontalBarRechart
                    items={comparisonData.map((row) => ({
                      key: row.accountId,
                      label: row.accountName.length > 16 ? `${row.accountName.slice(0, 15)}…` : row.accountName,
                      value: -Math.abs(Number(row.maxDrawdownPercent ?? 0)),
                      color: Number(row.maxDrawdownPercent ?? 0) > 6 ? 'var(--signal-loss)' : 'var(--signal-caution)',
                      tooltipTitle: row.accountName,
                      subtitle: `${row.accountType} · ${row.totalClosedTrades ?? 0} closed`,
                      badge: { text: `-${row.maxDrawdownPercent ?? 0}%`, tone: 'loss' },
                      tooltipRows: [
                        { label: 'Max DD %', value: `-${row.maxDrawdownPercent ?? 0}%`, tone: 'text-loss' },
                        { label: 'Max DD $', value: `-${formatMoney(row.maxDrawdownAmount ?? 0, row.currency)}`, tone: 'text-loss' },
                        { label: 'Net P/L', value: formatMoney(row.netProfitLoss ?? 0, row.currency, { signed: true }) },
                      ],
                    }))}
                    neutralPositive
                    emptyText="Close trades across accounts to compare drawdown depth."
                    height={220}
                  />
                </section>

                <section className="panel panel-pad" aria-label="Single account risk diagnostics">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                    <div>
                      <div className="panel-title">Per-Account Risk &amp; Drawdown Audit</div>
                      <div className="panel-subtitle">
                        Daily/Weekly loss thresholds, consecutive loss streaks, and R:R profile
                      </div>
                    </div>
                    {comparisonData.length > 0 && (
                      <select
                        className="desk-select"
                        value={riskAccountId}
                        onChange={(e) => setRiskAccountId(e.target.value)}
                        aria-label="Select account for risk audit"
                      >
                        {comparisonData.map((acc) => (
                          <option key={acc.accountId} value={acc.accountId}>
                            {acc.accountName} ({acc.currency})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {!riskData ? (
                    <div className="desk-empty">
                      <div className="desk-empty-desc">Select an account above to inspect detailed risk telemetry.</div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                      <div className="fx-zone-alt" style={{ padding: 14 }}>
                        <span className="label-kicker">Max Drawdown</span>
                        <div className="mono-num tone-neg" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                          -{formatMoney(riskData.maxDrawdownAmount ?? 0, riskData.currency)}
                        </div>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>
                          {riskData.maxDrawdownPercent ?? 0}% peak-to-trough
                        </span>
                      </div>

                      <div className="fx-zone-alt" style={{ padding: 14 }}>
                        <span className="label-kicker">Current Drawdown</span>
                        <div className="mono-num" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                          {formatMoney(riskData.currentDrawdown ?? 0, riskData.currency)}
                        </div>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>
                          Live excursion below HWM
                        </span>
                      </div>

                      <div className="fx-zone-alt" style={{ padding: 14 }}>
                        <span className="label-kicker">Loss Streaks</span>
                        <div className="mono-num" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                          {riskData.maxConsecutiveLosses ?? 0} max · {riskData.currentConsecutiveLosses ?? 0} active
                        </div>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>
                          Consecutive losing trades
                        </span>
                      </div>

                      <div className="fx-zone-alt" style={{ padding: 14 }}>
                        <span className="label-kicker">Avg Risk : Reward</span>
                        <div className="mono-num tone-pos" style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>
                          {riskData.riskReward?.averageRMultiple !== null &&
                          riskData.riskReward?.averageRMultiple !== undefined
                            ? formatR(riskData.riskReward.averageRMultiple)
                            : '—'}
                        </div>
                        <span className="muted" style={{ fontSize: '0.75rem' }}>
                          Across R-tagged closed trades
                        </span>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
