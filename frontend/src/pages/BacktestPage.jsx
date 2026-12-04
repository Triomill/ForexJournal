import { useState, useEffect, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Camera,
  CheckCircle2,
  FlaskConical,
  Lock,
  Pencil,
  Scale,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';
import {
  buildMonotonePath,
  clamp,
  findPointOnSvgPathAtX,
  resolveEquityMilestoneIndex,
} from '../components/analytics/chartUtils.js';
import SymbolIcon from '../components/SymbolIcon.jsx';
import {
  ChartEmptyPlaceholder,
  DivergingHorizontalBarRechart,
  DivergingVerticalBarRechart,
  DonutDistributionRechart,
} from '../components/analytics/AnalyticsChartsSuite.jsx';
import { SERIES_PALETTE, SESSION_COLOR_MAP } from '../config/chartMotion.js';
import BacktestSessionModal from '../components/BacktestSessionModal.jsx';
import BacktestTradeModal, { BACKTEST_SESSION_LABELS } from '../components/BacktestTradeModal.jsx';
import BacktestTradeDetailModal from '../components/BacktestTradeDetailModal.jsx';

function formatProfitFactor(pf, totalTrades, wins, losses) {
  if (!totalTrades || totalTrades === 0) return '—';
  if (wins > 0 && losses === 0 && pf == null) return '∞';
  if (pf == null) return '—';
  return Number(pf).toFixed(2);
}

function formatR(val) {
  const num = Number(val ?? 0);
  if (num > 0) return `+${num.toFixed(1)}R`;
  if (num < 0) return `-${Math.abs(num).toFixed(1)}R`;
  return '0.0R';
}

function ScopeBadge({ scope }) {
  if (scope === 'LIVE_PROP') {
    return (
      <span className="bt-scope-badge live">
        <span className="inline-flex-icon">
          <TrendingUp size={12} aria-hidden="true" />
          <span>LIVE / PROP STRATEGY</span>
        </span>
      </span>
    );
  }
  return (
    <span className="bt-scope-badge experimental">
      <span className="inline-flex-icon">
        <FlaskConical size={12} aria-hidden="true" />
        <span>BACKTEST-ONLY</span>
      </span>
    </span>
  );
}

function WinRateBar({ winRate = 0, trades = 0 }) {
  return (
    <div className="playbook-wr-bar" aria-hidden="true">
      <div
        className={`playbook-wr-fill ${winRate >= 50 ? 'win' : 'loss'}`}
        style={{
          width: `${trades > 0 ? Math.min(100, Math.max(4, winRate)) : 0}%`,
        }}
      />
    </div>
  );
}

function InteractiveEquityChart({ points = [], mode = 'USD', currency = 'USD', startingBalance = 10000 }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const svgRef = useRef(null);
  const curvePathRef = useRef(null);
  const crosshairRef = useRef(null);
  const trackerDotRef = useRef(null);
  const trackerGlowRef = useRef(null);
  const tooltipRef = useRef(null);
  const pathLenRef = useRef(0);
  const rafRef = useRef(null);
  const targetXRef = useRef(null);
  const currentXRef = useRef(null);
  const hoveredRef = useRef(false);
  const hoverIdxRef = useRef(null);

  const width = 760;
  const height = 240;
  const padLeft = 60;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const hasData = Boolean(points && points.length > 1);
  const baseline = mode === 'R' ? 0 : startingBalance;
  const values = hasData
    ? points.map((p) => (mode === 'R' ? Number(p.cumulativeR) : Number(p.simulatedBalance)))
    : [baseline, baseline];
  const finalVal = values[values.length - 1];
  const isPositive = finalVal >= baseline;
  const strokeColor = isPositive ? 'var(--signal-profit)' : 'var(--signal-loss)';

  const rawMin = Math.min(baseline, ...values);
  const rawMax = Math.max(baseline, ...values);
  const padRange = Math.max((rawMax - rawMin) * 0.12, mode === 'R' ? 1 : startingBalance * 0.01);
  const minVal = rawMin - padRange;
  const maxVal = rawMax + padRange;
  const span = maxVal - minVal || 1;

  const coords = useMemo(() => {
    if (!hasData) return [];
    return points.map((pt, idx) => {
      const val = mode === 'R' ? Number(pt.cumulativeR) : Number(pt.simulatedBalance);
      const x = padLeft + (idx / Math.max(1, points.length - 1)) * plotW;
      const y = padTop + (1 - (val - minVal) / span) * plotH;
      return { x, y, pt, val };
    });
  }, [hasData, points, mode, padLeft, plotW, padTop, plotH, minVal, span]);

  const lineD = useMemo(() => buildMonotonePath(coords), [coords]);
  const baselineY = padTop + (1 - (baseline - minVal) / span) * plotH;
  const areaD =
    coords.length > 1
      ? `${lineD} L${coords[coords.length - 1].x.toFixed(2)},${(padTop + plotH).toFixed(2)} L${coords[0].x.toFixed(2)},${(padTop + plotH).toFixed(2)} Z`
      : '';

  useLayoutEffect(() => {
    if (curvePathRef.current && typeof curvePathRef.current.getTotalLength === 'function') {
      pathLenRef.current = curvePathRef.current.getTotalLength();
    } else {
      pathLenRef.current = 0;
    }
  }, [lineD]);

  const stepLerpLoop = useCallback(() => {
    rafRef.current = null;
    if (!hoveredRef.current || targetXRef.current === null || coords.length <= 1) return;

    const targetX = targetXRef.current;
    const prevX = currentXRef.current === null ? targetX : currentXRef.current;
    const diff = targetX - prevX;
    const nextX = Math.abs(diff) < 0.35 ? targetX : prevX + diff * 0.36;
    currentXRef.current = nextX;

    const pt = findPointOnSvgPathAtX(curvePathRef.current, nextX, pathLenRef.current, coords);
    if (crosshairRef.current) {
      crosshairRef.current.setAttribute('x1', pt.x.toFixed(2));
      crosshairRef.current.setAttribute('x2', pt.x.toFixed(2));
      crosshairRef.current.style.opacity = '1';
    }
    if (trackerGlowRef.current) {
      trackerGlowRef.current.setAttribute('cx', pt.x.toFixed(2));
      trackerGlowRef.current.setAttribute('cy', pt.y.toFixed(2));
      trackerGlowRef.current.style.opacity = '1';
    }
    if (trackerDotRef.current) {
      trackerDotRef.current.setAttribute('cx', pt.x.toFixed(2));
      trackerDotRef.current.setAttribute('cy', pt.y.toFixed(2));
      trackerDotRef.current.style.opacity = '1';
    }
    if (tooltipRef.current && svgRef.current) {
      const rect = svgRef.current.getBoundingClientRect();
      const pxScale = rect.width > 0 ? rect.width / width : 1;
      const pyScale = rect.height > 0 ? rect.height / height : 1;
      const tipW = tooltipRef.current.offsetWidth || 195;
      const tipH = tooltipRef.current.offsetHeight || 68;
      const pxX = pt.x * pxScale;
      const pxY = pt.y * pyScale;
      const flipLeft = pxX + 16 + tipW > rect.width - 8;
      const tx = flipLeft ? Math.max(8, pxX - tipW - 16) : Math.min(rect.width - tipW - 8, pxX + 16);
      const ty = clamp(pxY - tipH * 0.5, 8, Math.max(8, rect.height - tipH - 8));
      tooltipRef.current.style.right = 'auto';
      tooltipRef.current.style.left = '0';
      tooltipRef.current.style.top = '0';
      tooltipRef.current.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
    }

    const nextIdx = resolveEquityMilestoneIndex(coords, pt.x);
    if (nextIdx !== hoverIdxRef.current) {
      hoverIdxRef.current = nextIdx;
      setHoverIdx(nextIdx);
    }

    if (Math.abs(targetX - nextX) >= 0.35 && hoveredRef.current) {
      rafRef.current = window.requestAnimationFrame(stepLerpLoop);
    }
  }, [coords, width, height]);

  const handleMouseMove = useCallback(
    (e) => {
      if (!svgRef.current || coords.length <= 1) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const localX = clamp(
        ((e.clientX - rect.left) * width) / rect.width,
        coords[0].x,
        coords[coords.length - 1].x
      );
      hoveredRef.current = true;
      targetXRef.current = localX;
      if (currentXRef.current === null) currentXRef.current = localX;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(stepLerpLoop);
      }
    },
    [coords, width, stepLerpLoop]
  );

  const handleMouseLeave = useCallback(() => {
    hoveredRef.current = false;
    targetXRef.current = null;
    currentXRef.current = null;
    hoverIdxRef.current = null;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (crosshairRef.current) crosshairRef.current.style.opacity = '0';
    if (trackerGlowRef.current) trackerGlowRef.current.style.opacity = '0';
    if (trackerDotRef.current) trackerDotRef.current.style.opacity = '0';
    setHoverIdx(null);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (!hasData) {
    return (
      <ChartEmptyPlaceholder
        icon={<BarChart3 size={14} />}
        statusLabel="Ready to Simulate"
        text="Log at least 1 executed backtest trade in this session to trace its equity curve."
      />
    );
  }

  const yTicks = [maxVal, baseline, minVal];
  const activeCoord = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div
      className="bt-chart-wrap"
      style={{ cursor: 'crosshair' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {activeCoord && (
        <div ref={tooltipRef} className="bt-chart-tooltip">
          <strong>
            {activeCoord.pt.index === 0
              ? 'Initial Capital'
              : `Trade #${activeCoord.pt.index} · ${activeCoord.pt.label}`}
          </strong>
          <span>
            {mode === 'R'
              ? `Cumulative: ${formatR(activeCoord.pt.cumulativeR)}`
              : `Balance: ${formatCurrencyAmount(activeCoord.pt.simulatedBalance, currency)}`}
          </span>
          {activeCoord.pt.index > 0 && (
            <span className="muted">
              {activeCoord.pt.outcome} · {formatR(activeCoord.pt.rMultiple)} (
              {formatCurrencyAmount(activeCoord.pt.pnl, currency, { signed: true })})
            </span>
          )}
        </div>
      )}

      <svg
        ref={svgRef}
        className="bt-equity-svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Simulated equity curve chart"
      >
        <defs>
          <linearGradient id="btEquityGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((t, i) => {
          const y = padTop + (1 - (t - minVal) / span) * plotH;
          return (
            <g key={i}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={i === 1 ? 'var(--border-strong)' : 'var(--chart-grid)'}
                strokeDasharray={i === 1 ? '4 4' : undefined}
              />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--chart-axis)">
                {mode === 'R' ? `${t.toFixed(1)}R` : `$${Math.round(t).toLocaleString()}`}
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          y1={baselineY}
          x2={width - padRight}
          y2={baselineY}
          stroke="var(--border-strong)"
          strokeDasharray="4 4"
        />

        <path d={areaD} fill="url(#btEquityGrad)" />
        <path
          ref={curvePathRef}
          d={lineD}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c, idx) => (
          <circle
            key={idx}
            cx={c.x}
            cy={c.y}
            r={hoverIdx === idx ? 5 : coords.length <= 25 ? 3.2 : 2.1}
            fill={
              c.pt.outcome === 'LOSS'
                ? 'var(--signal-loss)'
                : c.pt.outcome === 'WIN'
                  ? 'var(--signal-profit)'
                  : strokeColor
            }
            stroke="var(--chart-dot-bg)"
            strokeWidth="1.5"
          />
        ))}

        <line
          ref={crosshairRef}
          className="an-eq-crosshair"
          x1={padLeft}
          x2={padLeft}
          y1={padTop}
          y2={padTop + plotH}
          stroke="var(--border-strong)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />
        <circle
          ref={trackerGlowRef}
          className="an-eq-tracker-glow"
          cx={coords[0].x}
          cy={coords[0].y}
          r="10"
          fill={strokeColor}
          fillOpacity="0.22"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />
        <circle
          ref={trackerDotRef}
          className="an-eq-tracker-dot"
          cx={coords[0].x}
          cy={coords[0].y}
          r="5.2"
          fill="var(--chart-dot-bg)"
          stroke={strokeColor}
          strokeWidth="2.5"
          style={{ opacity: 0, pointerEvents: 'none' }}
        />
      </svg>
    </div>
  );
}

export default function BacktestPage() {
  const { user } = useAuth();
  const currency = user?.reportingCurrency || 'USD';

  const [sessions, setSessions] = useState([]);
  const [strategies, setStrategies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [scopeTab, setScopeTab] = useState('ALL'); // ALL | LIVE_PROP | BACKTEST_ONLY
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // View 2 State (Inside a Session)
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('OVERVIEW'); // OVERVIEW | MATRIX
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [chartMode, setChartMode] = useState('USD'); // USD | R
  const [confirmDeleteSession, setConfirmDeleteSession] = useState(false);

  // Inside Session Trade Filters
  const [tradeSearch, setTradeSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');

  // Modals
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState(null);
  const [detailTrade, setDetailTrade] = useState(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [btRes, stratRes] = await Promise.all([
        api.backtests.list(),
        api.strategies.list().catch(() => ({ data: { strategies: [] } })),
      ]);
      setSessions(btRes.data?.sessions || []);
      setStrategies(stratRes.data?.strategies || []);
    } catch (err) {
      setError(err.message || 'Failed to load backtest sessions.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSessionDetail = useCallback(async (sessionId) => {
    setLoadingDetail(true);
    setError('');
    try {
      const res = await api.backtests.get(sessionId);
      setActiveSession(res.data?.session || null);
    } catch (err) {
      setError(err.message || 'Failed to load backtest session details.');
      setActiveSessionId(null);
      setActiveSession(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (activeSessionId) {
      setConfirmDeleteSession(false);
      setTradeSearch('');
      setOutcomeFilter('ALL');
      setWorkspaceTab('OVERVIEW');
      loadSessionDetail(activeSessionId);
    } else {
      setActiveSession(null);
    }
  }, [activeSessionId, loadSessionDetail]);

  const counts = useMemo(() => {
    let live = 0;
    let experimental = 0;
    let inProgress = 0;
    let completed = 0;
    for (const s of sessions) {
      if (s.strategyScope === 'LIVE_PROP') live += 1;
      else experimental += 1;
      if (s.status === 'COMPLETED') completed += 1;
      else if (s.status === 'IN_PROGRESS') inProgress += 1;
    }
    return {
      all: sessions.length,
      live,
      experimental,
      inProgress,
      completed,
    };
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (scopeTab !== 'ALL' && s.strategyScope !== scopeTab) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.symbol?.toLowerCase().includes(q) ||
        s.strategyName?.toLowerCase().includes(q) ||
        s.customStrategyName?.toLowerCase().includes(q)
      );
    });
  }, [sessions, scopeTab, statusFilter, searchQuery]);

  const filteredTrades = useMemo(() => {
    const allTrades = activeSession?.trades || [];
    const q = tradeSearch.trim().toLowerCase();
    return allTrades.filter((t) => {
      if (outcomeFilter !== 'ALL' && t.outcome !== outcomeFilter) return false;
      if (!q) return true;
      const posLabel = t.position === 'BUY' ? 'long buy' : 'short sell';
      return (
        t.symbol?.toLowerCase().includes(q) ||
        posLabel.includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    });
  }, [activeSession?.trades, tradeSearch, outcomeFilter]);

  async function handleSaveSession(payload) {
    if (editingSession) {
      const res = await api.backtests.update(editingSession.id, payload);
      if (activeSessionId === editingSession.id && res.data?.session) {
        setActiveSession(res.data.session);
      }
      await loadSessions();
    } else {
      const res = await api.backtests.create(payload);
      const created = res.data?.session;
      await loadSessions();
      if (created?.id) {
        setActiveSessionId(created.id);
        setActiveSession(created);
      }
    }
    setSessionModalOpen(false);
    setEditingSession(null);
  }

  async function handleDeleteSession() {
    if (!activeSession) return;
    try {
      await api.backtests.remove(activeSession.id);
      setActiveSessionId(null);
      setActiveSession(null);
      setConfirmDeleteSession(false);
      await loadSessions();
    } catch (err) {
      setError(err.message || 'Unable to delete backtest session.');
    }
  }

  async function handlePromoteStrategy() {
    if (!activeSession) return;
    setPromoting(true);
    setError('');
    setNotice('');
    try {
      const res = await api.backtests.promoteStrategy(activeSession.id);
      if (res.data?.session) {
        setActiveSession(res.data.session);
      }
      await loadSessions();
      const promotedName = res.data?.strategy?.name || activeSession.strategyName;
      setNotice(`Promoted "${promotedName}" to your Live / Prop Strategies menu!`);
    } catch (err) {
      setError(err.message || 'Unable to promote strategy.');
    } finally {
      setPromoting(false);
    }
  }

  async function handleSaveTrade(payload, queuedFiles = []) {
    if (!activeSession) return;
    let res;
    if (editingTrade) {
      res = await api.backtests.updateTrade(activeSession.id, editingTrade.id, payload);
    } else {
      res = await api.backtests.addTrade(activeSession.id, payload);
    }

    let updatedSession = res.data?.session;
    const targetTradeId = res.data?.trade?.id || editingTrade?.id;

    if (queuedFiles.length > 0 && targetTradeId) {
      const fd = new FormData();
      for (const file of queuedFiles) {
        fd.append('screenshots', file);
      }
      const uploadRes = await api.backtests.uploadScreenshots(activeSession.id, targetTradeId, fd);
      if (uploadRes.data?.session) {
        updatedSession = uploadRes.data.session;
      }
    }

    if (updatedSession) {
      setActiveSession(updatedSession);
    }
    await loadSessions();
    setTradeModalOpen(false);
    setEditingTrade(null);
  }

  async function handleDeleteTrade(tradeId) {
    if (!activeSession) return;
    try {
      const res = await api.backtests.removeTrade(activeSession.id, tradeId);
      if (res.data?.session) setActiveSession(res.data.session);
      await loadSessions();
    } catch (err) {
      setError(err.message || 'Failed to delete backtest trade.');
    }
  }

  async function handleDeleteTradeScreenshot(tradeId, screenshotId) {
    if (!activeSession) return;
    const res = await api.backtests.deleteScreenshot(activeSession.id, tradeId, screenshotId);
    if (res.data?.session) {
      setActiveSession(res.data.session);
    }
    await loadSessions();
  }

  // ===================== VIEW 2: INSIDE A BACKTEST SESSION =====================
  if (activeSessionId) {
    const kpis = activeSession?.kpis || activeSession || {};
    const matrices = activeSession?.matrices || {};
    const liveComparison = activeSession?.liveComparison || null;
    const isLiveProp = activeSession?.strategyScope === 'LIVE_PROP';

    const byDirLong = matrices.byDirection?.LONG || { trades: 0, wins: 0, losses: 0, winRate: 0, totalR: 0, netPnl: 0, avgR: 0 };
    const byDirShort = matrices.byDirection?.SHORT || { trades: 0, wins: 0, losses: 0, winRate: 0, totalR: 0, netPnl: 0, avgR: 0 };
    const bySession = matrices.bySession || [];
    const byDayOfWeek = matrices.byDayOfWeek || [];
    const bySymbol = matrices.bySymbol || [];
    const byGrade = matrices.byGrade || [];
    const byDiscipline = matrices.byDiscipline || {
      followedRules: { trades: 0, winRate: 0, totalR: 0, netPnl: 0 },
      brokeRules: { trades: 0, winRate: 0, totalR: 0, netPnl: 0 },
    };
    const byEmotion = matrices.byEmotion || [];
    const outcomeDist = matrices.outcomeDistribution || { totalLogged: 0, items: [] };

    return (
      <div className="dash-cockpit">
        <div className="bt-workspace-topbar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setNotice('');
              setActiveSessionId(null);
            }}
          >
            ← All Sessions
          </button>
          <span className="tag tag-info">
            <Lock size={11} aria-hidden="true" />
            <span>Isolated Sandbox · Never affects Live or Prop Account Balances</span>
          </span>
        </div>

        {error && <div className="desk-alert error">{error}</div>}
        {notice && <div className="desk-alert success">{notice}</div>}

        {loadingDetail && !activeSession ? (
          <div className="panel desk-empty">
            <div className="desk-empty-desc">Loading backtest session…</div>
          </div>
        ) : activeSession ? (
          <>
            {/* Top Session Header */}
            <header className="fx-module-banner is-lab fx-dot-matrix">
              <div className="bt-workspace-title-row">
                <SymbolIcon symbol={activeSession.symbol} size={42} />
                <div>
                  <div className="actions-row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h1 className="fx-editorial" style={{ margin: 0, fontSize: '1.45rem' }}>
                      {activeSession.name}
                    </h1>
                    <ScopeBadge scope={activeSession.strategyScope} />
                    <span
                      className={`tag ${
                        activeSession.status === 'COMPLETED' ? 'tag-profit' : 'tag-info'
                      }`}
                    >
                      {activeSession.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="actions-row" style={{ gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.28rem' }}>
                    <span className="muted" style={{ fontSize: '0.84rem' }}>
                      {isLiveProp ? 'Live / Prop Strategy:' : 'Backtest-Only:'}{' '}
                      <strong style={{ color: 'var(--text)' }}>
                        {activeSession.strategyName || activeSession.customStrategyName || 'Custom Study'}
                      </strong>
                      {' · '}
                      {activeSession.symbol} · {activeSession.timeframe}
                      {activeSession.dateFrom || activeSession.dateTo
                        ? ` · ${activeSession.dateFrom || 'Any'} → ${activeSession.dateTo || 'Present'}`
                        : ''}
                      {' · '}
                      {formatCurrencyAmount(activeSession.startingBalance, currency)} ({activeSession.riskPerTradePercent}% risk/trade)
                    </span>

                    {!isLiveProp && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm bt-promote-btn"
                        disabled={promoting}
                        onClick={handlePromoteStrategy}
                      >
                        {promoting ? (
                          'Promoting...'
                        ) : (
                          <span className="inline-flex-icon">
                            <ArrowUpRight size={13} aria-hidden="true" />
                            <span>Promote to Live Strategies</span>
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="actions-row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setEditingSession(activeSession);
                    setSessionModalOpen(true);
                  }}
                >
                  <span className="inline-flex-icon">
                    <Pencil size={13} aria-hidden="true" />
                    <span>Edit Session</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setConfirmDeleteSession((p) => !p)}
                >
                  <span className="inline-flex-icon">
                    <Trash2 size={13} aria-hidden="true" />
                    <span>Delete Session</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setEditingTrade(null);
                    setTradeModalOpen(true);
                  }}
                >
                  + Log Backtest Trade
                </button>
              </div>
            </header>

            {confirmDeleteSession && (
              <div className="prop-breach-banner" style={{ marginBottom: '1rem' }}>
                <div className="prop-breach-content">
                  <strong>Delete &ldquo;{activeSession.name}&rdquo;?</strong>
                  <span>All journaled trades and screenshots inside this session will be deleted permanently.</span>
                </div>
                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setConfirmDeleteSession(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={handleDeleteSession}
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            )}

            {/* Backtest vs Live/Prop Reality Check (Only for LIVE_PROP Sessions) */}
            {isLiveProp && liveComparison && (
              <div className="fx-zone-blueprint" style={{ padding: '14px 18px' }}>
                <div className="bt-reality-head">
                  <strong>
                    <span className="inline-flex-icon">
                      <Scale size={14} aria-hidden="true" />
                      <span>Backtest vs. Live / Prop Reality Check</span>
                    </span>
                  </strong>
                  <span className="muted" style={{ fontSize: '0.78rem' }}>
                    Comparing {kpis.totalTrades ?? 0} backtest trades vs.{' '}
                    {liveComparison.liveTradesCount} closed real/prop trades for &ldquo;
                    {activeSession.strategyName}&rdquo;
                  </span>
                </div>

                <div className="bt-reality-grid">
                  <div className="bt-reality-cell">
                    <span className="bt-kpi-label">WIN RATE (BT vs LIVE)</span>
                    <div className="bt-reality-pair">
                      <strong>{kpis.winRate ?? 0}% BT</strong>
                      <span className="muted">vs</span>
                      <strong className="text-profit">{liveComparison.liveWinRate}% Live</strong>
                    </div>
                  </div>

                  <div className="bt-reality-cell">
                    <span className="bt-kpi-label">TOTAL R (BT vs LIVE)</span>
                    <div className="bt-reality-pair">
                      <strong>{formatR(kpis.totalR)} BT</strong>
                      <span className="muted">vs</span>
                      <strong>{formatR(liveComparison.liveTotalR)} Live</strong>
                    </div>
                  </div>

                  <div className="bt-reality-cell">
                    <span className="bt-kpi-label">PROFIT FACTOR (BT vs LIVE)</span>
                    <div className="bt-reality-pair">
                      <strong>
                        {formatProfitFactor(kpis.profitFactor, kpis.totalTrades, kpis.wins, kpis.losses)} BT
                      </strong>
                      <span className="muted">vs</span>
                      <strong>
                        {liveComparison.liveTradesCount === 0
                          ? '—'
                          : liveComparison.liveProfitFactor === null
                            ? '∞'
                            : Number(liveComparison.liveProfitFactor).toFixed(2)}{' '}
                        Live
                      </strong>
                    </div>
                  </div>

                  <div className="bt-reality-cell">
                    <span className="bt-kpi-label">REAL / PROP NET P&amp;L</span>
                    <div className="bt-reality-pair">
                      <strong
                        className={
                          liveComparison.liveNetPnl >= 0 ? 'text-profit' : 'text-loss'
                        }
                      >
                        {formatCurrencyAmount(liveComparison.liveNetPnl, currency, { signed: true })}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Workspace Sub-Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div className="seg-control" role="tablist" aria-label="Workspace sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'OVERVIEW'}
                  className={`seg-btn ${workspaceTab === 'OVERVIEW' ? 'active' : ''}`}
                  onClick={() => setWorkspaceTab('OVERVIEW')}
                >
                  Overview &amp; Trades ({(activeSession.trades || []).length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspaceTab === 'MATRIX'}
                  className={`seg-btn ${workspaceTab === 'MATRIX' ? 'active' : ''}`}
                  onClick={() => setWorkspaceTab('MATRIX')}
                >
                  Analytics Matrix (7 Views)
                </button>
              </div>
            </div>

            {workspaceTab === 'OVERVIEW' ? (
              <div className="dash-cockpit">
                {/* Core KPI Strip Row 1 */}
                <section className="metric-strip cols-4" aria-label="Backtest primary metrics">
                  <div className="metric-cell">
                    <span className="metric-label">Win Rate (W / L / BE)</span>
                    <strong className="metric-value">{kpis.winRate ?? 0}%</strong>
                    <span className="metric-sub mono-num">
                      {kpis.wins ?? 0}W / {kpis.losses ?? 0}L / {kpis.breakEvens ?? 0}BE
                      {(kpis.missed ?? 0) > 0 ? ` · ${kpis.missed} Missed` : ''}
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Simulated Net P&amp;L</span>
                    <strong
                      className={`metric-value ${
                        (kpis.simulatedNetPnl ?? 0) > 0
                          ? 'tone-pos'
                          : (kpis.simulatedNetPnl ?? 0) < 0
                            ? 'tone-neg'
                            : ''
                      }`}
                    >
                      {formatCurrencyAmount(kpis.simulatedNetPnl ?? 0, currency, {
                        signed: (kpis.simulatedNetPnl ?? 0) !== 0,
                      })}
                    </strong>
                    <span className="metric-sub mono-num">
                      Sim Balance: {formatCurrencyAmount(kpis.currentSimulatedBalance ?? 0, currency)}
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Total R</span>
                    <strong
                      className={`metric-value ${
                        (kpis.totalR ?? 0) > 0
                          ? 'tone-pos'
                          : (kpis.totalR ?? 0) < 0
                            ? 'tone-neg'
                            : ''
                      }`}
                    >
                      {formatR(kpis.totalR)}
                    </strong>
                    <span className="metric-sub mono-num">
                      Avg W: +{kpis.avgWinR ?? 0}R · Avg L: -{kpis.avgLossR ?? 0}R
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Expectancy</span>
                    <strong
                      className={`metric-value ${
                        (kpis.expectancyR ?? 0) > 0
                          ? 'tone-pos'
                          : (kpis.expectancyR ?? 0) < 0
                            ? 'tone-neg'
                            : ''
                      }`}
                    >
                      {formatR(kpis.expectancyR)}
                    </strong>
                    <span className="metric-sub mono-num">
                      {formatCurrencyAmount(kpis.expectancyDollar ?? 0, currency, { signed: true })} / trade
                    </span>
                  </div>
                </section>

                {/* Core KPI Strip Row 2 */}
                <section className="metric-strip cols-4" aria-label="Backtest risk and discipline metrics">
                  <div className="metric-cell">
                    <span className="metric-label">Profit Factor</span>
                    <strong className="metric-value">
                      {formatProfitFactor(kpis.profitFactor, kpis.totalTrades, kpis.wins, kpis.losses)}
                    </strong>
                    <span className="metric-sub mono-num">
                      Streak: {kpis.maxWinStreak ?? 0}W · {kpis.maxLossStreak ?? 0}L
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Max Drawdown</span>
                    <strong className="metric-value tone-neg">
                      {(kpis.maxDrawdownR ?? 0) > 0 ? `-${kpis.maxDrawdownR}R` : '0.0R'}
                    </strong>
                    <span className="metric-sub mono-num">
                      -{formatCurrencyAmount(kpis.maxDrawdownAmount ?? 0, currency)} ({kpis.maxDrawdownPercent ?? 0}%)
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Avg Win / Avg Loss</span>
                    <strong className="metric-value" style={{ fontSize: '1rem' }}>
                      {formatCurrencyAmount(kpis.avgWinDollar ?? 0, currency)} /{' '}
                      {formatCurrencyAmount(kpis.avgLossDollar ?? 0, currency)}
                    </strong>
                    <span className="metric-sub mono-num">
                      {kpis.totalTrades ?? 0} executed trades
                    </span>
                  </div>

                  <div className="metric-cell">
                    <span className="metric-label">Rule Compliance</span>
                    <strong className="metric-value">{kpis.ruleComplianceRate ?? 100}%</strong>
                    <span className="metric-sub mono-num">
                      {byDiscipline.followedRules?.trades ?? 0} followed · {byDiscipline.brokeRules?.trades ?? 0} broke
                    </span>
                  </div>
                </section>

                {/* Interactive Simulated Equity Curve */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Simulated Equity Curve</div>
                      <div className="panel-subtitle">
                        Computed from individual trades journaled in this session
                      </div>
                    </div>

                    <div className="seg-control" role="tablist" aria-label="Equity chart scale">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={chartMode === 'USD'}
                        className={`seg-btn ${chartMode === 'USD' ? 'active' : ''}`}
                        onClick={() => setChartMode('USD')}
                      >
                        Dollars ({currency})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={chartMode === 'R'}
                        className={`seg-btn ${chartMode === 'R' ? 'active' : ''}`}
                        onClick={() => setChartMode('R')}
                      >
                        R-Multiple
                      </button>
                    </div>
                  </div>

                  <div className="panel-pad">
                    <InteractiveEquityChart
                      points={activeSession.equityPoints || []}
                      mode={chartMode}
                      currency={currency}
                      startingBalance={activeSession.startingBalance}
                    />
                  </div>
                </section>

                {/* Individual Backtest Trades Journal Table */}
                <section className="panel">
                  <div className="panel-head" style={{ flexWrap: 'wrap' }}>
                    <div>
                      <div className="panel-title">
                        Journaled Backtest Trades ({filteredTrades.length})
                      </div>
                      <div className="panel-subtitle">
                        Click any row to inspect psychology review and replay charts
                      </div>
                    </div>

                    <div className="ledger-filter-group">
                      <input
                        type="search"
                        className="desk-input"
                        style={{ width: 200 }}
                        value={tradeSearch}
                        onChange={(e) => setTradeSearch(e.target.value)}
                        placeholder="Search symbol, side…"
                        aria-label="Filter backtest trades"
                      />
                      <select
                        className="desk-select"
                        value={outcomeFilter}
                        onChange={(e) => setOutcomeFilter(e.target.value)}
                        aria-label="Filter by outcome"
                      >
                        <option value="ALL">All Outcomes</option>
                        <option value="WIN">WIN</option>
                        <option value="LOSS">LOSS</option>
                        <option value="BREAK_EVEN">BE</option>
                        <option value="MISSED">MISSED</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setEditingTrade(null);
                          setTradeModalOpen(true);
                        }}
                      >
                        + Log Backtest Trade
                      </button>
                    </div>
                  </div>

                  {(activeSession.trades || []).length === 0 ? (
                    <div className="desk-empty">
                      <div className="desk-empty-icon">
                        <TrendingUp size={16} />
                      </div>
                      <div className="desk-empty-title">No trades journaled in this session</div>
                      <div className="desk-empty-desc">
                        Log your first replay trade to compute KPIs, equity progression, and all 7 analytical matrices.
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setEditingTrade(null);
                          setTradeModalOpen(true);
                        }}
                      >
                        + Log Backtest Trade
                      </button>
                    </div>
                  ) : filteredTrades.length === 0 ? (
                    <div className="desk-empty">
                      <div className="desk-empty-title">No matching trades</div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setTradeSearch('');
                          setOutcomeFilter('ALL');
                        }}
                      >
                        Clear Filters
                      </button>
                    </div>
                  ) : (
                    <div className="ledger-wrap">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Symbol</th>
                            <th>Side</th>
                            <th>Outcome</th>
                            <th className="num">RR</th>
                            <th className="num">Sim P&amp;L</th>
                            <th>Session</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTrades.map((tr) => {
                            const isLong = tr.position === 'BUY';
                            const shotsCount = Array.isArray(tr.screenshots) ? tr.screenshots.length : 0;
                            return (
                              <tr
                                key={tr.id}
                                className="ledger-row"
                                tabIndex={0}
                                onClick={() => setDetailTrade(tr)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setDetailTrade(tr);
                                  }
                                }}
                              >
                                <td className="mono-num">{tr.tradeDate}</td>
                                <td>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                    <SymbolIcon symbol={tr.symbol} size={18} />
                                    <strong className="mono-num">{tr.symbol}</strong>
                                    {shotsCount > 0 && (
                                      <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: '0.73rem' }}>
                                        <Camera size={12} aria-hidden="true" />
                                        <span>{shotsCount}</span>
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td>
                                  <span className={`tag ${isLong ? 'tag-profit' : 'tag-loss'}`}>
                                    {isLong ? 'LONG' : 'SHORT'}
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`tag ${
                                      tr.outcome === 'WIN'
                                        ? 'tag-profit'
                                        : tr.outcome === 'LOSS'
                                          ? 'tag-loss'
                                          : tr.outcome === 'MISSED'
                                            ? ''
                                            : 'tag-info'
                                    }`}
                                  >
                                    {tr.outcome === 'BREAK_EVEN' ? 'BE' : tr.outcome}
                                  </span>
                                </td>
                                <td
                                  className={`num mono-num ${
                                    tr.rMultiple > 0
                                      ? 'tone-pos'
                                      : tr.rMultiple < 0
                                        ? 'tone-neg'
                                        : ''
                                  }`}
                                >
                                  {formatR(tr.rMultiple)}
                                </td>
                                <td
                                  className={`num mono-num ${
                                    tr.simulatedPnl > 0
                                      ? 'tone-pos'
                                      : tr.simulatedPnl < 0
                                        ? 'tone-neg'
                                        : ''
                                  }`}
                                  style={{ fontWeight: 600 }}
                                >
                                  {formatCurrencyAmount(tr.simulatedPnl, currency, {
                                    signed: tr.simulatedPnl !== 0,
                                  })}
                                </td>
                                <td>
                                  {tr.tradingSession
                                    ? BACKTEST_SESSION_LABELS[tr.tradingSession] || tr.tradingSession
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            ) : (
              /* ==================== VISUAL ANALYTICS MATRIX VIEW (7 Views) ==================== */
              <div className="diag-grid-2">
                {/* 1. Direction Donut (Long vs Short) */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Direction Split (Long vs. Short)</div>
                      <div className="panel-subtitle">Simulated directional execution &amp; win rate</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DonutDistributionRechart
                      segments={[
                        {
                          key: 'LONG',
                          label: 'Long (BUY)',
                          value: Number(byDirLong.trades ?? 0),
                          color: '#2458d3',
                          badgeTone: byDirLong.totalR >= 0 ? 'win' : 'loss',
                          rightText: `${byDirLong.trades} (${byDirLong.winRate}%)`,
                          tooltipRows: [
                            { label: 'Trades', value: `${byDirLong.trades} (${byDirLong.wins}W / ${byDirLong.losses}L)` },
                            { label: 'Total R', value: formatR(byDirLong.totalR), tone: byDirLong.totalR >= 0 ? 'text-profit' : 'text-loss' },
                            { label: 'Net P&L', value: formatCurrencyAmount(byDirLong.netPnl, currency, { signed: true }) },
                          ],
                        },
                        {
                          key: 'SHORT',
                          label: 'Short (SELL)',
                          value: Number(byDirShort.trades ?? 0),
                          color: '#c85a17',
                          badgeTone: byDirShort.totalR >= 0 ? 'win' : 'loss',
                          rightText: `${byDirShort.trades} (${byDirShort.winRate}%)`,
                          tooltipRows: [
                            { label: 'Trades', value: `${byDirShort.trades} (${byDirShort.wins}W / ${byDirShort.losses}L)` },
                            { label: 'Total R', value: formatR(byDirShort.totalR), tone: byDirShort.totalR >= 0 ? 'text-profit' : 'text-loss' },
                            { label: 'Net P&L', value: formatCurrencyAmount(byDirShort.netPnl, currency, { signed: true }) },
                          ],
                        },
                      ]}
                      centerValue={`${(byDirLong.trades ?? 0) + (byDirShort.trades ?? 0)}`}
                      centerLabel="Trades"
                      emptyText="Log Long or Short replay trades to compare bias."
                    />
                  </div>
                </section>

                {/* 2. Outcome Distribution Donut */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Outcome Distribution</div>
                      <div className="panel-subtitle">Wins, losses, break-even &amp; missed replays</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DonutDistributionRechart
                      segments={(outcomeDist.items || []).map((item) => ({
                        key: item.outcome,
                        label: item.label,
                        value: Number(item.count ?? 0),
                        color:
                          item.outcome === 'WIN'
                            ? '#0d8a5f'
                            : item.outcome === 'LOSS'
                              ? '#d1344b'
                              : item.outcome === 'MISSED'
                                ? '#6d4aff'
                                : '#64748b',
                        badgeTone: item.outcome === 'WIN' ? 'win' : item.outcome === 'LOSS' ? 'loss' : 'info',
                        rightText: `${item.count} (${item.percent}%)`,
                      }))}
                      centerValue={`${kpis.winRate ?? 0}%`}
                      centerLabel="Win Rate"
                      emptyText="Log replay trades to inspect outcome distribution."
                    />
                  </div>
                </section>

                {/* 3. Session Matrix Chart */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Session Performance (R)</div>
                      <div className="panel-subtitle">NY AM / NY PM / London / Asia attribution</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingVerticalBarRechart
                      items={bySession.map((row) => ({
                        key: row.session,
                        label: BACKTEST_SESSION_LABELS[row.session] || row.session,
                        value: Number(row.totalR ?? 0),
                        color: SESSION_COLOR_MAP[row.session] || SERIES_PALETTE[0],
                        empty: row.trades === 0,
                        tooltipTitle: BACKTEST_SESSION_LABELS[row.session] || row.session,
                        subtitle: `${row.trades} trades`,
                        badge: row.trades > 0 ? { text: `${row.winRate}% WR`, tone: row.totalR >= 0 ? 'win' : 'loss' } : null,
                        tooltipRows: [
                          { label: 'Total R', value: formatR(row.totalR), tone: row.totalR >= 0 ? 'text-profit' : 'text-loss' },
                          { label: 'Net P&L', value: formatCurrencyAmount(row.netPnl, currency, { signed: true }) },
                          { label: 'Win Rate', value: `${row.winRate}%` },
                        ],
                      }))}
                      unitMode="R"
                      currency={currency}
                      emptyText="Tag sessions on replay trades to compare session edge."
                      height={230}
                    />
                  </div>
                </section>

                {/* 4. Day of Week Matrix Chart */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Day of Week Attribution (R)</div>
                      <div className="panel-subtitle">Mon – Sun simulated R expectancy</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingVerticalBarRechart
                      items={byDayOfWeek.map((row) => ({
                        key: row.day,
                        label: row.day,
                        value: Number(row.totalR ?? 0),
                        empty: row.trades === 0,
                        tooltipTitle: `${row.day} Replay Edge`,
                        subtitle: `${row.trades} trades`,
                        badge: row.trades > 0 ? { text: `${row.winRate}% WR`, tone: row.totalR >= 0 ? 'win' : 'loss' } : null,
                        tooltipRows: [
                          { label: 'Total R', value: formatR(row.totalR), tone: row.totalR >= 0 ? 'text-profit' : 'text-loss' },
                          { label: 'Net P&L', value: formatCurrencyAmount(row.netPnl, currency, { signed: true }) },
                          { label: 'Win Rate', value: `${row.winRate}%` },
                        ],
                      }))}
                      unitMode="R"
                      currency={currency}
                      emptyText="Log replay trades to inspect weekday distribution."
                      height={230}
                    />
                  </div>
                </section>

                {/* 5. Symbol Matrix Horizontal Bars */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Symbol Edge (R)</div>
                      <div className="panel-subtitle">Simulated net R by instrument</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingHorizontalBarRechart
                      items={bySymbol.map((row) => ({
                        key: row.symbol,
                        label: row.symbol,
                        value: Number(row.totalR ?? 0),
                        tooltipTitle: row.symbol,
                        subtitle: `${row.trades} trades`,
                        badge: { text: `${row.winRate}% WR`, tone: row.totalR >= 0 ? 'win' : 'loss' },
                        tooltipRows: [
                          { label: 'Total R', value: formatR(row.totalR), tone: row.totalR >= 0 ? 'text-profit' : 'text-loss' },
                          { label: 'Net P&L', value: formatCurrencyAmount(row.netPnl, currency, { signed: true }) },
                        ],
                      }))}
                      unitMode="R"
                      currency={currency}
                      emptyText="Log trades to compare symbol performance."
                      height={220}
                    />
                  </div>
                </section>

                {/* 6. Emotion Impact Horizontal Bars */}
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Emotion Impact (R)</div>
                      <div className="panel-subtitle">Psychological state vs. simulated R</div>
                    </div>
                  </div>
                  <div className="panel-pad">
                    <DivergingHorizontalBarRechart
                      items={byEmotion.map((row) => ({
                        key: row.emotion,
                        label: row.emotion,
                        value: Number(row.totalR ?? 0),
                        tooltipTitle: `Emotion: ${row.emotion}`,
                        subtitle: `${row.trades} trades`,
                        badge: { text: `${row.winRate}% WR`, tone: row.totalR >= 0 ? 'win' : 'loss' },
                        tooltipRows: [
                          { label: 'Total R', value: formatR(row.totalR), tone: row.totalR >= 0 ? 'text-profit' : 'text-loss' },
                          { label: 'Net P&L', value: formatCurrencyAmount(row.netPnl, currency, { signed: true }) },
                        ],
                      }))}
                      unitMode="R"
                      currency={currency}
                      emptyText="Tag emotions in Step 2 of Backtest Trade logging to plot emotion edge."
                      height={220}
                    />
                  </div>
                </section>

                {/* 7. Rule Discipline & Execution Grades (S -> F) */}
                <section className="panel" style={{ gridColumn: '1 / -1' }}>
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Rule Discipline &amp; Execution Grade Matrix (S → F)</div>
                      <div className="panel-subtitle">Plan compliance vs. rule breaks alongside setup quality grades</div>
                    </div>
                  </div>
                  <div className="panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="diag-grid-2">
                      {[byDiscipline.followedRules, byDiscipline.brokeRules].map((row) => (
                        <div key={row.label} className="fx-zone-alt" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <strong className={row.followedRules ? 'tone-pos' : 'tone-neg'}>
                              {row.followedRules ? (
                                <span className="inline-flex-icon">
                                  <CheckCircle2 size={14} aria-hidden="true" />
                                  <span>Followed Rules</span>
                                </span>
                              ) : (
                                <span className="inline-flex-icon">
                                  <AlertTriangle size={14} aria-hidden="true" />
                                  <span>Broke Rule</span>
                                </span>
                              )}
                            </strong>
                            <span className="muted mono-num" style={{ fontSize: '0.78rem' }}>
                              {row.trades} trades · {row.winRate}% WR
                            </span>
                            <strong className={`mono-num ${row.totalR >= 0 ? 'tone-pos' : 'tone-neg'}`}>
                              {formatR(row.totalR)} ({formatCurrencyAmount(row.netPnl, currency, { signed: true })})
                            </strong>
                          </div>
                          <WinRateBar winRate={row.winRate} trades={row.trades} />
                        </div>
                      ))}
                    </div>

                    <div className="bt-grade-grid">
                      {byGrade.map((g) => (
                        <div key={g.grade} className="bt-grade-cell">
                          <strong>Grade {g.grade}</strong>
                          <span className="muted" style={{ fontSize: '0.74rem' }}>
                            {g.trades} trades · {g.winRate}% WR
                          </span>
                          <span className={`mono-num ${g.totalR >= 0 ? 'tone-pos' : 'tone-neg'}`}>
                            {formatR(g.totalR)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </>
        ) : null}

        {sessionModalOpen && (
          <BacktestSessionModal
            session={editingSession}
            strategies={strategies}
            currency={currency}
            onClose={() => {
              setSessionModalOpen(false);
              setEditingSession(null);
            }}
            onSave={handleSaveSession}
          />
        )}

        {tradeModalOpen && activeSession && (
          <BacktestTradeModal
            session={activeSession}
            trade={editingTrade}
            strategies={strategies}
            currency={currency}
            onClose={() => {
              setTradeModalOpen(false);
              setEditingTrade(null);
            }}
            onSave={handleSaveTrade}
            onDeleteScreenshot={handleDeleteTradeScreenshot}
          />
        )}

        {detailTrade && activeSession && (
          <BacktestTradeDetailModal
            session={activeSession}
            trade={detailTrade}
            currency={currency}
            onClose={() => setDetailTrade(null)}
            onEdit={(tr) => {
              setDetailTrade(null);
              setEditingTrade(tr);
              setTradeModalOpen(true);
            }}
            onDelete={handleDeleteTrade}
          />
        )}
      </div>
    );
  }

  // ===================== VIEW 1: BACKTEST SESSIONS LEDGER =====================
  return (
    <div className="dash-cockpit">
      {/* Quant R&D Sandbox Masthead */}
      <header className="fx-module-banner is-lab fx-dot-matrix">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-lab)' }}>
            Quant R&amp;D Sandbox · Zero Live Contamination
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Backtest Replay &amp; Edge Validation Lab
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Simulate historical hypotheses in completely isolated sessions, compare against live
            playbook returns, and promote validated ideas in one click.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag">
            <Lock size={11} />
            <span>Isolated Tables</span>
          </span>
          <span className="tag mono-num">{counts.all} Sessions</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingSession(null);
              setSessionModalOpen(true);
            }}
          >
            + New Session
          </button>
        </div>
      </header>

      <section className="ledger-filter-bar" aria-label="Backtest sessions controls">
        <div className="ledger-filter-group">
          <div className="ledger-search-wrap">
            <Search size={14} className="ledger-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="ledger-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions…"
              aria-label="Search backtest sessions"
            />
          </div>

          <div className="seg-control" role="tablist" aria-label="Filter sessions">
            {[
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'IN_PROGRESS', label: `In Progress (${counts.inProgress})` },
              { id: 'COMPLETED', label: `Completed (${counts.completed})` },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === pill.id}
                className={`seg-btn ${statusFilter === pill.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(pill.id)}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {sessions.length > 0 && (
            <div className="seg-control" role="tablist" aria-label="Strategy scope filter">
              {[
                { id: 'ALL', label: `All Scopes` },
                { id: 'LIVE_PROP', label: `Live/Prop (${counts.live})` },
                { id: 'BACKTEST_ONLY', label: `R&D (${counts.experimental})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={scopeTab === tab.id}
                  className={`seg-btn ${scopeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setScopeTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ledger-filter-group">
          <span className="tag">
            <Lock size={11} />
            <span>Isolated Sandbox</span>
          </span>
        </div>
      </section>

      {error && <div className="desk-alert error">{error}</div>}

      {loading ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Loading backtest sessions…</div>
        </div>
      ) : sessions.length === 0 ? (
        <section className="panel desk-empty">
          <div className="desk-empty-icon">
            <FlaskConical size={18} />
          </div>
          <div className="desk-empty-title">No backtest sessions yet</div>
          <div className="desk-empty-desc">
            Create an isolated session linked to a Live/Prop Strategy or an experimental R&amp;D
            hypothesis to log replay trades without touching live balances.
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditingSession(null);
              setSessionModalOpen(true);
            }}
          >
            + Create Backtest Session
          </button>
        </section>
      ) : filteredSessions.length === 0 ? (
        <section className="panel desk-empty">
          <div className="desk-empty-icon">
            <Search size={16} />
          </div>
          <div className="desk-empty-title">No matching backtest sessions</div>
          <div className="desk-empty-desc">
            Try switching the scope tab, status filter, or clearing your search.
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setScopeTab('ALL');
              setSearchQuery('');
              setStatusFilter('ALL');
            }}
          >
            Reset Filters
          </button>
        </section>
      ) : (
        <section className="panel" aria-label="Backtest sessions ledger">
          <div className="panel-head">
            <div>
              <span className="panel-title">Research Sessions</span>
              <span className="panel-subtitle" style={{ marginLeft: 8 }}>
                Click any session to open its replay workspace
              </span>
            </div>
            <span className="tag">{filteredSessions.length} sessions</span>
          </div>

          <div className="ledger-wrap ledger-desktop-table">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Session &amp; Symbol</th>
                  <th>Timeframe</th>
                  <th>Strategy / Idea</th>
                  <th>Scope</th>
                  <th>Status</th>
                  <th className="num">Trades</th>
                  <th className="num">Win Rate</th>
                  <th className="num">Total R</th>
                  <th className="num">Sim Net P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((sess) => (
                  <tr
                    key={sess.id}
                    className="ledger-row"
                    tabIndex={0}
                    onClick={() => setActiveSessionId(sess.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveSessionId(sess.id);
                      }
                    }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <SymbolIcon symbol={sess.symbol} size={22} />
                        <div>
                          <strong>{sess.name}</strong>
                          <div className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                            {sess.symbol}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="tag mono-num">{sess.timeframe}</span>
                    </td>

                    <td>
                      {sess.strategyName || sess.customStrategyName ? (
                        <span>{sess.strategyName || sess.customStrategyName}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>

                    <td>
                      <ScopeBadge scope={sess.strategyScope} />
                    </td>

                    <td>
                      <span
                        className={`tag ${
                          sess.status === 'COMPLETED' ? 'tag-profit' : 'tag-info'
                        }`}
                      >
                        {sess.status === 'IN_PROGRESS' ? 'IN PROGRESS' : sess.status}
                      </span>
                    </td>

                    <td className="num mono-num">{sess.totalTrades ?? 0}</td>

                    <td className="num mono-num">
                      {sess.totalTrades > 0 ? `${sess.winRate}%` : '—'}
                    </td>

                    <td
                      className={`num mono-num ${
                        sess.totalTrades === 0
                          ? 'muted'
                          : sess.totalR > 0
                            ? 'tone-pos'
                            : sess.totalR < 0
                              ? 'tone-neg'
                              : ''
                      }`}
                    >
                      {formatR(sess.totalR)}
                    </td>

                    <td
                      className={`num mono-num ${
                        sess.totalTrades === 0
                          ? 'muted'
                          : sess.simulatedNetPnl > 0
                            ? 'tone-pos'
                            : sess.simulatedNetPnl < 0
                              ? 'tone-neg'
                              : ''
                      }`}
                      style={{ fontWeight: 600 }}
                    >
                      {formatCurrencyAmount(sess.simulatedNetPnl, currency, {
                        signed: sess.simulatedNetPnl !== 0,
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ledger-mobile-list">
            {filteredSessions.map((sess) => (
              <div
                key={`mob-${sess.id}`}
                className="ledger-mobile-item"
                onClick={() => setActiveSessionId(sess.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <SymbolIcon symbol={sess.symbol} size={22} />
                  <div>
                    <strong>{sess.name}</strong>
                    <div className="muted" style={{ fontSize: '0.73rem', marginTop: 2 }}>
                      {sess.symbol} · {sess.timeframe} · {sess.totalTrades ?? 0} trades
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div
                    className={`mono-num ${
                      sess.simulatedNetPnl > 0 ? 'tone-pos' : sess.simulatedNetPnl < 0 ? 'tone-neg' : 'muted'
                    }`}
                    style={{ fontWeight: 600, fontSize: '0.88rem' }}
                  >
                    {formatCurrencyAmount(sess.simulatedNetPnl, currency, {
                      signed: sess.simulatedNetPnl !== 0,
                    })}
                  </div>
                  <div className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                    {formatR(sess.totalR)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {sessionModalOpen && (
        <BacktestSessionModal
          session={editingSession}
          strategies={strategies}
          currency={currency}
          onClose={() => {
            setSessionModalOpen(false);
            setEditingSession(null);
          }}
          onSave={handleSaveSession}
        />
      )}
    </div>
  );
}
