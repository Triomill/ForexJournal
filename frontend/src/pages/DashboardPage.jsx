import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Flame,
  FlaskConical,
  Landmark,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import MonthlyTradingCalendar from '../components/MonthlyTradingCalendar.jsx';
import PropLifecyclePanel, { getPropPhaseBadgeLabel } from '../components/PropLifecyclePanel.jsx';
import SymbolIcon from '../components/SymbolIcon.jsx';
import TradeDetailModal from '../components/TradeDetailModal.jsx';
import TradeFormModal from '../components/TradeFormModal.jsx';
import { MiniWinRateArc } from '../components/analytics/AnalyticsChartsSuite.jsx';
import { SERIES_PALETTE } from '../config/chartMotion.js';
import {
  buildMonotonePath,
  clamp,
  findPointOnSvgPathAtX,
} from '../components/analytics/chartUtils.js';
import { formatAccountTypeLabel, formatCurrencyAmount } from '../utils/formatters.js';

function formatSignedCurrency(amount, currency = 'USD', masked = false) {
  if (masked) return '••••••';
  if (amount === null || amount === undefined || amount === '') {
    return formatCurrencyAmount(0, currency);
  }
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return formatCurrencyAmount(amount, currency);
  }
  const absFormatted = formatCurrencyAmount(Math.abs(num), currency);
  if (num < 0) return `-${absFormatted}`;
  return `+${absFormatted}`;
}

function computeWinStreak(closedTrades = []) {
  const ordered = [...closedTrades].sort((a, b) => {
    const dateCmp = String(b.tradeDate || '').localeCompare(String(a.tradeDate || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });

  let streak = 0;
  for (const t of ordered) {
    if (t.outcome === 'WIN') streak += 1;
    else break;
  }
  return streak;
}

function isAccountInCategory(account, category) {
  if (!account) return false;
  if (category === 'REAL') {
    return account.accountType === 'LIVE' || account.accountType === 'DEMO';
  }
  if (category === 'FUNDED') {
    return account.accountType === 'PROP_FUNDED';
  }
  if (category === 'EVAL') {
    return account.accountType === 'PROP_CHALLENGE';
  }
  return true;
}

function summarizeCategoryPnl(accountsList, fallbackCurrency = 'USD') {
  if (accountsList.length === 0) {
    return { amount: 0, currency: fallbackCurrency, count: 0, conflict: false };
  }
  const currencies = [...new Set(accountsList.map((a) => a.currency || fallbackCurrency))];
  const amount = accountsList.reduce((sum, a) => sum + Number(a.netProfitLoss || 0), 0);
  return {
    amount,
    currency: currencies[0] || fallbackCurrency,
    count: accountsList.length,
    conflict: currencies.length > 1,
  };
}

function computeDeskHealthScore({ winRate, profitFactor, totalClosed, winStreak }) {
  if (!totalClosed) return { score: 0, label: 'No Closed Trades' };
  const wrPart = Math.min(35, ((Number(winRate || 0) / 70) * 35));
  const pfVal = Number(profitFactor || 0);
  const pfPart = Number.isFinite(pfVal) ? Math.min(40, (pfVal / 2.5) * 40) : 35;
  const volPart = Math.min(15, (totalClosed / 20) * 15);
  const streakPart = Math.min(10, winStreak * 2.5);
  const score = Math.round(Math.min(100, wrPart + pfPart + volPart + streakPart));
  const label = score >= 80 ? 'Institutional' : score >= 60 ? 'Consistent' : score >= 40 ? 'Developing' : 'Early Stage';
  return { score, label };
}

function EquityCanvasPanel({
  usdPoints = [],
  rPoints = [],
  netNum = 0,
  netR = 0,
  maxDrawdownAmount = null,
  currency = 'USD',
  formattedNet = '$0.00',
  hasCurrencyConflict = false,
  privacyMode = false,
  loading = false,
}) {
  const [unit, setUnit] = useState(hasCurrencyConflict ? 'R' : 'USD');

  useEffect(() => {
    if (hasCurrencyConflict && unit === 'USD') {
      setUnit('R');
    }
  }, [hasCurrencyConflict, unit]);

  const activePoints = unit === 'R' ? rPoints : usdPoints;
  const activeNet = unit === 'R' ? netR : netNum;
  const points =
    activePoints.length >= 2
      ? activePoints
      : [
          { val: 0, label: 'Baseline', meta: '' },
          { val: 0, label: 'Baseline', meta: '' },
        ];
  const series = points.map((p) => p.val);

  const width = 900;
  const height = 220;
  const padX = 14;
  const padYTop = 18;
  const padYBottom = 16;
  const usableW = width - padX * 2;
  const usableH = height - padYTop - padYBottom;

  const svgRef = useRef(null);
  const curvePathRef = useRef(null);
  const crosshairRef = useRef(null);
  const trackerDotRef = useRef(null);
  const pathLenRef = useRef(0);
  const rafRef = useRef(null);
  const targetXRef = useRef(null);
  const currentXRef = useRef(null);
  const hoveredRef = useRef(false);
  const [hoverIndex, setHoverIndex] = useState(null);

  const minVal = Math.min(...series, 0);
  const maxVal = Math.max(...series, 0);
  const hasRange = maxVal - minVal > 0.0001;

  const coords = useMemo(
    () =>
      series.map((val, idx) => {
        const x =
          padX + (series.length === 1 ? usableW / 2 : (idx / (series.length - 1)) * usableW);
        const y = hasRange
          ? padYTop + usableH - ((val - minVal) / (maxVal - minVal)) * usableH
          : padYTop + usableH * 0.55;
        return { x, y, val };
      }),
    [series, padX, usableW, padYTop, usableH, hasRange, minVal, maxVal]
  );

  const zeroY = hasRange
    ? padYTop + usableH - ((0 - minVal) / (maxVal - minVal)) * usableH
    : padYTop + usableH * 0.55;

  const linePath = useMemo(() => buildMonotonePath(coords), [coords]);
  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const areaPath = `${linePath} L ${lastCoord.x.toFixed(2)} ${zeroY.toFixed(2)} L ${firstCoord.x.toFixed(2)} ${zeroY.toFixed(2)} Z`;

  useLayoutEffect(() => {
    if (curvePathRef.current && typeof curvePathRef.current.getTotalLength === 'function') {
      pathLenRef.current = curvePathRef.current.getTotalLength();
    } else {
      pathLenRef.current = 0;
    }
  }, [linePath]);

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
    if (trackerDotRef.current) {
      trackerDotRef.current.setAttribute('cx', pt.x.toFixed(2));
      trackerDotRef.current.setAttribute('cy', pt.y.toFixed(2));
      trackerDotRef.current.style.opacity = '1';
    }

    if (Math.abs(targetX - nextX) >= 0.35 && hoveredRef.current) {
      rafRef.current = window.requestAnimationFrame(stepLerpLoop);
    }
  }, [coords]);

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
      const ratio = (localX - padX) / usableW;
      const idx = clamp(Math.round(ratio * (coords.length - 1)), 0, coords.length - 1);
      setHoverIndex(idx);

      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(stepLerpLoop);
      }
    },
    [coords, width, padX, usableW, stepLerpLoop]
  );

  const handleMouseLeave = useCallback(() => {
    hoveredRef.current = false;
    targetXRef.current = null;
    currentXRef.current = null;
    setHoverIndex(null);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (crosshairRef.current) crosshairRef.current.style.opacity = '0';
    if (trackerDotRef.current) trackerDotRef.current.style.opacity = '0';
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const isNegative = activeNet < 0;
  const strokeColor = isNegative ? 'var(--signal-loss)' : 'var(--signal-profit)';

  const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
  const readoutValue = hoveredPoint
    ? unit === 'R'
      ? `${hoveredPoint.val >= 0 ? '+' : ''}${hoveredPoint.val.toFixed(2)}R`
      : formatSignedCurrency(hoveredPoint.val, currency, privacyMode)
    : unit === 'R'
      ? `${netR >= 0 ? '+' : ''}${netR.toFixed(2)}R`
      : privacyMode
        ? '••••••'
        : formattedNet;

  const readoutLabel = hoveredPoint
    ? hoveredPoint.meta
      ? `${hoveredPoint.label} (${hoveredPoint.meta})`
      : hoveredPoint.label
    : `Net Realized P/L (${unit === 'R' ? 'R-Multiples' : currency})`;

  const activeVal = hoverIndex !== null ? coords[hoverIndex]?.val ?? 0 : activeNet;

  return (
    <div className="dash-masthead-chart">
      <div className="dash-masthead-top">
        <div>
          <span className="fx-eyebrow">{readoutLabel}</span>
          <div
            className={`dash-masthead-figure ${
              activeVal > 0 ? 'tone-pos' : activeVal < 0 ? 'tone-neg' : ''
            }`}
          >
            {loading ? '—' : readoutValue}
          </div>
        </div>

        <div className="seg-control" role="group" aria-label="Equity unit">
          {!hasCurrencyConflict && (
            <button
              type="button"
              className={`seg-btn ${unit === 'USD' ? 'active' : ''}`}
              onClick={() => setUnit('USD')}
            >
              {currency}
            </button>
          )}
          <button
            type="button"
            className={`seg-btn ${unit === 'R' ? 'active' : ''}`}
            onClick={() => setUnit('R')}
          >
            R-Mult
          </button>
        </div>
      </div>

      <div
        className="dash-equity-box"
        style={{ padding: 0, cursor: coords.length > 1 ? 'crosshair' : 'default' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <svg
          ref={svgRef}
          className="dash-equity-svg"
          style={{ height: 220 }}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Cumulative profit and loss progression (${unit})`}
        >
          {[0.25, 0.5, 0.75].map((ratio) => {
            const yPos = padYTop + usableH * ratio;
            return (
              <line
                key={ratio}
                x1={padX}
                y1={yPos}
                x2={width - padX}
                y2={yPos}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
            );
          })}

          <line
            x1={padX}
            y1={zeroY}
            x2={width - padX}
            y2={zeroY}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          <path
            d={areaPath}
            fill={isNegative ? 'var(--signal-loss-soft)' : 'var(--signal-profit-soft)'}
          />
          <path
            ref={curvePathRef}
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={lastCoord.x}
            cy={lastCoord.y}
            r="3.8"
            fill={strokeColor}
            stroke="var(--bg-surface)"
            strokeWidth="2"
          />

          <line
            ref={crosshairRef}
            x1={padX}
            x2={padX}
            y1={padYTop}
            y2={height - padYBottom}
            stroke="var(--text-muted)"
            strokeWidth="1"
            strokeDasharray="3 3"
            style={{ opacity: 0, pointerEvents: 'none' }}
          />
          <circle
            ref={trackerDotRef}
            cx={lastCoord.x}
            cy={lastCoord.y}
            r="4.5"
            fill="var(--bg-surface)"
            stroke={strokeColor}
            strokeWidth="2"
            style={{ opacity: 0, pointerEvents: 'none' }}
          />
        </svg>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.72rem',
            color: 'var(--text-muted)',
            paddingTop: 6,
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <span className="mono-num">
            Trough:{' '}
            {unit === 'R'
              ? `${minVal.toFixed(2)}R`
              : formatSignedCurrency(minVal, currency, privacyMode)}
          </span>
          <span className="mono-num">
            {series.length <= 2 && series[0] === 0 && series[1] === 0
              ? 'No closed trades yet'
              : maxDrawdownAmount !== null && unit === 'USD'
                ? `Max DD: ${privacyMode ? '••••' : formatCurrencyAmount(maxDrawdownAmount, currency)}`
                : `${series.length - 1} closed trade${series.length - 1 === 1 ? '' : 's'}`}
          </span>
          <span className="mono-num">
            Peak:{' '}
            {unit === 'R'
              ? `${maxVal.toFixed(2)}R`
              : formatSignedCurrency(maxVal, currency, privacyMode)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const outletCtx = useOutletContext() || {};
  const privacyMode = Boolean(outletCtx.privacyMode);
  const { user } = useAuth();
  const {
    accounts,
    selectedAccountId,
    setSelectedAccountId,
    selectedAccount,
    resetChallenge,
    refreshAccounts,
  } = useAccounts();

  const [categoryFilter, setCategoryFilter] = useState(null); // null | 'REAL' | 'FUNDED' | 'EVAL'
  const [dashboard, setDashboard] = useState(null);
  const [calMonthDate, setCalMonthDate] = useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  });
  const [calendarData, setCalendarData] = useState(null);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState(null);
  const [closedTradesForHero, setClosedTradesForHero] = useState([]);
  const [strategies, setStrategies] = useState([]);
  const [selectedPropEvaluation, setSelectedPropEvaluation] = useState(null);
  const [resettingProp, setResettingProp] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [inspectedTrade, setInspectedTrade] = useState(null);
  const [editingTrade, setEditingTrade] = useState(null);
  const [confirmDeleteTrade, setConfirmDeleteTrade] = useState(null);

  const activeAccounts = useMemo(
    () => accounts.filter((acc) => acc.status !== 'ARCHIVED'),
    [accounts]
  );

  const accountsMap = useMemo(() => {
    const m = new Map();
    for (const a of accounts) m.set(a.id, a);
    return m;
  }, [accounts]);

  const realAccounts = useMemo(
    () => activeAccounts.filter((acc) => isAccountInCategory(acc, 'REAL')),
    [activeAccounts]
  );
  const fundedAccounts = useMemo(
    () => activeAccounts.filter((acc) => isAccountInCategory(acc, 'FUNDED')),
    [activeAccounts]
  );
  const evalAccounts = useMemo(
    () => activeAccounts.filter((acc) => isAccountInCategory(acc, 'EVAL')),
    [activeAccounts]
  );

  const defaultCurrency = user?.reportingCurrency || 'USD';
  const realSummary = useMemo(
    () => summarizeCategoryPnl(realAccounts, defaultCurrency),
    [realAccounts, defaultCurrency]
  );
  const fundedSummary = useMemo(
    () => summarizeCategoryPnl(fundedAccounts, defaultCurrency),
    [fundedAccounts, defaultCurrency]
  );
  const evalSummary = useMemo(
    () => summarizeCategoryPnl(evalAccounts, defaultCurrency),
    [evalAccounts, defaultCurrency]
  );

  const scopedCategoryAccounts = useMemo(() => {
    if (selectedAccountId !== AGGREGATED_ACCOUNT_MODE || !categoryFilter) return null;
    return activeAccounts.filter((acc) => isAccountInCategory(acc, categoryFilter));
  }, [activeAccounts, selectedAccountId, categoryFilter]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (scopedCategoryAccounts && scopedCategoryAccounts.length === 0) {
      setDashboard({
        scope: 'AGGREGATED',
        accountCount: 0,
        currencyConflict: false,
        currency: defaultCurrency,
        currencies: [defaultCurrency],
        startingBalance: '0.00',
        currentBalance: '0.00',
        netProfitLoss: '0.00',
        totalTrades: 0,
        totalClosedTrades: 0,
        openTradesCount: 0,
        winningTrades: 0,
        losingTrades: 0,
        breakEvenTrades: 0,
        winRate: null,
        profitFactor: null,
        averageWin: '0.00',
        averageLoss: '0.00',
        equityCurve: [],
        dailyPerformance: [],
        strategyBreakdown: [],
        recentTrades: [],
        drawdown: null,
      });
      setClosedTradesForHero([]);
      setLastSyncedAt(new Date());
      setLoading(false);
      return;
    }

    const scopeParam =
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE
        ? { accountId: selectedAccountId }
        : scopedCategoryAccounts
          ? { accountIds: scopedCategoryAccounts.map((a) => a.id).join(',') }
          : {};

    try {
      const [dashRes, tradesRes, stratRes] = await Promise.all([
        api.analytics.dashboard(scopeParam),
        api.trades
          .list({
            ...(selectedAccountId !== AGGREGATED_ACCOUNT_MODE
              ? { accountId: selectedAccountId }
              : {}),
            status: 'CLOSED',
            sortBy: 'tradeDate',
            sortOrder: 'desc',
            limit: 100,
          })
          .catch(() => null),
        api.strategies.list().catch(() => null),
      ]);

      const rawTrades = tradesRes?.data?.trades || [];
      const scopedIdsSet = scopedCategoryAccounts
        ? new Set(scopedCategoryAccounts.map((a) => a.id))
        : null;
      const filteredHeroTrades = scopedIdsSet
        ? rawTrades.filter((t) => scopedIdsSet.has(t.accountId))
        : rawTrades;

      setDashboard(dashRes.data);
      setClosedTradesForHero(filteredHeroTrades);
      setStrategies(stratRes?.data?.strategies || []);
      setLastSyncedAt(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, scopedCategoryAccounts, defaultCurrency]);

  const loadCalendarData = useCallback(async () => {
    setCalendarLoading(true);
    setCalendarError(null);

    if (scopedCategoryAccounts && scopedCategoryAccounts.length === 0) {
      setCalendarData(null);
      setCalendarLoading(false);
      return;
    }

    const scopeParam =
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE
        ? { accountId: selectedAccountId }
        : scopedCategoryAccounts
          ? { accountIds: scopedCategoryAccounts.map((a) => a.id).join(',') }
          : {};

    try {
      const res = await api.calendar.get({
        ...scopeParam,
        year: calMonthDate.year,
        month: calMonthDate.month,
      });
      setCalendarData(res.data || null);
    } catch (err) {
      setCalendarData(null);
      setCalendarError(err.message || 'Unable to load trading calendar.');
    } finally {
      setCalendarLoading(false);
    }
  }, [selectedAccountId, scopedCategoryAccounts, calMonthDate.year, calMonthDate.month]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    loadCalendarData();
  }, [loadCalendarData]);

  const isSelectedProp =
    selectedAccount &&
    (selectedAccount.accountType === 'PROP_CHALLENGE' ||
      selectedAccount.accountType === 'PROP_FUNDED');

  const loadSelectedPropEval = useCallback(async () => {
    if (!isSelectedProp || !selectedAccount?.id) {
      setSelectedPropEvaluation(null);
      return;
    }
    try {
      const res = await api.propFirms.evaluation(selectedAccount.id);
      setSelectedPropEvaluation(res.data?.evaluation || null);
    } catch {
      setSelectedPropEvaluation(null);
    }
  }, [isSelectedProp, selectedAccount?.id]);

  useEffect(() => {
    loadSelectedPropEval();
  }, [loadSelectedPropEval]);

  useEffect(() => {
    function handleTradeSaved() {
      loadDashboardData();
      loadCalendarData();
      loadSelectedPropEval();
    }
    window.addEventListener('forex-journal:trade-saved', handleTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleTradeSaved);
  }, [loadDashboardData, loadCalendarData, loadSelectedPropEval]);

  async function handleResetPropChallenge(accountId) {
    setResettingProp(true);
    setError(null);
    try {
      await resetChallenge(accountId);
      await Promise.all([loadDashboardData(), loadCalendarData(), loadSelectedPropEval()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setResettingProp(false);
    }
  }

  async function handleSaveEditedTrade(payload) {
    if (!editingTrade) return [];
    const res = await api.trades.update(editingTrade.id, payload);
    await refreshAccounts();
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    setEditingTrade(null);
    return res.data?.trade ? [res.data.trade] : [];
  }

  async function handleConfirmedDelete() {
    if (!confirmDeleteTrade) return;
    try {
      await api.trades.remove(confirmDeleteTrade.id);
      setConfirmDeleteTrade(null);
      setInspectedTrade(null);
      await refreshAccounts();
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setError(err.message);
    }
  }

  function handleSelectCategory(cat) {
    setSelectedAccountId(AGGREGATED_ACCOUNT_MODE);
    setCategoryFilter((prev) => (prev === cat ? null : cat));
  }

  const currency = dashboard?.currency || selectedAccount?.currency || defaultCurrency;
  const netNum = Number(dashboard?.netProfitLoss || 0);

  const activeTradeCount =
    dashboard?.totalActiveTrades ??
    (dashboard?.totalClosedTrades ?? dashboard?.totalTrades ?? 0) +
      (dashboard?.openTradesCount ?? 0);

  const winStreak = useMemo(
    () =>
      dashboard && dashboard.currentWinStreak !== undefined
        ? dashboard.currentWinStreak
        : computeWinStreak(closedTradesForHero),
    [dashboard, closedTradesForHero]
  );

  const heroEquityPoints = useMemo(() => {
    if (dashboard?.equityCurve && dashboard.equityCurve.length > 0) {
      const startBal = Number(dashboard.startingBalance || 0);
      return [
        { val: 0, label: 'Baseline', meta: '' },
        ...dashboard.equityCurve.map((pt, idx) => {
          const cum = Number(pt.balance) - startBal;
          const delta = Number(pt.netResult || 0);
          const dateLabel = pt.tradeDate ? String(pt.tradeDate).slice(0, 10) : `Trade #${idx + 1}`;
          const metaParts = [
            pt.pair ? String(pt.pair).toUpperCase() : null,
            Number.isFinite(delta) ? formatSignedCurrency(delta, currency, privacyMode) : null,
          ].filter(Boolean);
          return {
            val: cum,
            label: dateLabel,
            meta: metaParts.join(' · '),
          };
        }),
      ];
    }
    if (closedTradesForHero.length > 0) {
      const chronological = [...closedTradesForHero].sort((a, b) =>
        String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
      );
      let running = 0;
      const pts = [{ val: 0, label: 'Baseline', meta: '' }];
      for (const t of chronological) {
        const delta = Number(t.netResult || 0);
        running += delta;
        pts.push({
          val: running,
          label: String(t.tradeDate || '').slice(0, 10),
          meta: `${String(t.pair || '').toUpperCase()} · ${formatSignedCurrency(delta, currency, privacyMode)}`,
        });
      }
      return pts;
    }
    return [
      { val: 0, label: 'Baseline', meta: '' },
      { val: 0, label: 'Baseline', meta: '' },
    ];
  }, [dashboard, closedTradesForHero, currency, privacyMode]);

  const { rPoints, totalR } = useMemo(() => {
    if (closedTradesForHero.length === 0) {
      return {
        rPoints: [
          { val: 0, label: 'Baseline', meta: '' },
          { val: 0, label: 'Baseline', meta: '' },
        ],
        totalR: 0,
      };
    }
    const chronological = [...closedTradesForHero].sort((a, b) =>
      String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''))
    );
    let running = 0;
    const pts = [{ val: 0, label: 'Baseline', meta: '' }];
    for (const t of chronological) {
      const rDelta = Number(t.rMultiple || 0);
      running += rDelta;
      pts.push({
        val: running,
        label: String(t.tradeDate || '').slice(0, 10),
        meta: `${String(t.pair || '').toUpperCase()} · ${rDelta >= 0 ? '+' : ''}${rDelta.toFixed(1)}R`,
      });
    }
    return { rPoints: pts, totalR: running };
  }, [closedTradesForHero]);

  const recentExecutions = useMemo(() => {
    if (closedTradesForHero.length > 0) return closedTradesForHero.slice(0, 7);
    return (dashboard?.recentTrades || []).slice(0, 7);
  }, [closedTradesForHero, dashboard]);

  const inspectedIdx = inspectedTrade
    ? recentExecutions.findIndex((t) => t.id === inspectedTrade.id)
    : -1;

  const lastSyncedLabel = lastSyncedAt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const winningTrades = Number(dashboard?.winningTrades || 0);
  const losingTrades = Number(dashboard?.losingTrades || 0);
  const totalClosed = Number(dashboard?.totalClosedTrades ?? dashboard?.totalTrades ?? 0);
  const hasConflict = Boolean(dashboard?.currencyConflict);

  const winRateNum =
    dashboard?.winRate !== null && dashboard?.winRate !== undefined ? Number(dashboard.winRate) : 0;
  const winRateDisplay =
    dashboard?.winRate !== null && dashboard?.winRate !== undefined
      ? `${winRateNum.toFixed(1)}%`
      : '0.0%';

  const netPnlDisplay = hasConflict
    ? 'Multi-CCY'
    : netNum === 0
      ? privacyMode
        ? '••••••'
        : formatCurrencyAmount(0, currency)
      : formatSignedCurrency(netNum, currency, privacyMode);

  const expectancyNum = totalClosed > 0 ? netNum / totalClosed : 0;
  const expectancyDisplay = hasConflict
    ? '—'
    : expectancyNum === 0
      ? privacyMode
        ? '••••'
        : formatCurrencyAmount(0, currency)
      : formatSignedCurrency(expectancyNum, currency, privacyMode);

  const avgWinNum = Number(dashboard?.averageWin || 0);
  const avgLossNum = Math.abs(Number(dashboard?.averageLoss || 0));

  const profitFactorDisplay =
    winningTrades > 0 && losingTrades === 0
      ? '∞'
      : totalClosed === 0
        ? '0.00'
        : dashboard?.profitFactor !== null && dashboard?.profitFactor !== undefined
          ? Number(dashboard.profitFactor).toFixed(2)
          : '0.00';

  const deskScore = computeDeskHealthScore({
    winRate: winRateNum,
    profitFactor: dashboard?.profitFactor,
    totalClosed,
    winStreak,
  });

  const rosterAccounts = scopedCategoryAccounts || activeAccounts;

  return (
    <div className="dash-cockpit">
      {/* Scope Category Strip */}
      <div className="page-toolbar" style={{ marginBottom: 0 }}>
        <div className="dash-scope-pills" role="group" aria-label="Filter dashboard category">
          <button
            type="button"
            className={`dash-scope-chip ${
              selectedAccountId === AGGREGATED_ACCOUNT_MODE && !categoryFilter ? 'active' : ''
            }`}
            onClick={() => {
              setCategoryFilter(null);
              setSelectedAccountId(AGGREGATED_ACCOUNT_MODE);
            }}
          >
            <span>All Active</span>
            <span className="mono-num muted">{activeAccounts.length}</span>
          </button>

          <button
            type="button"
            className={`dash-scope-chip ${
              selectedAccountId === AGGREGATED_ACCOUNT_MODE && categoryFilter === 'REAL'
                ? 'active'
                : ''
            }`}
            onClick={() => handleSelectCategory('REAL')}
          >
            <Landmark size={13} />
            <span>Real</span>
            <span
              className={`mono-num ${
                realSummary.amount > 0 ? 'tone-pos' : realSummary.amount < 0 ? 'tone-neg' : 'muted'
              }`}
            >
              {realSummary.conflict
                ? `${realSummary.count}`
                : formatSignedCurrency(realSummary.amount, realSummary.currency, privacyMode)}
            </span>
          </button>

          <button
            type="button"
            className={`dash-scope-chip ${
              selectedAccountId === AGGREGATED_ACCOUNT_MODE && categoryFilter === 'FUNDED'
                ? 'active'
                : ''
            }`}
            onClick={() => handleSelectCategory('FUNDED')}
          >
            <Trophy size={13} />
            <span>Funded</span>
            <span
              className={`mono-num ${
                fundedSummary.amount > 0
                  ? 'tone-pos'
                  : fundedSummary.amount < 0
                    ? 'tone-neg'
                    : 'muted'
              }`}
            >
              {fundedSummary.conflict
                ? `${fundedSummary.count}`
                : formatSignedCurrency(fundedSummary.amount, fundedSummary.currency, privacyMode)}
            </span>
          </button>

          <button
            type="button"
            className={`dash-scope-chip ${
              selectedAccountId === AGGREGATED_ACCOUNT_MODE && categoryFilter === 'EVAL'
                ? 'active'
                : ''
            }`}
            onClick={() => handleSelectCategory('EVAL')}
          >
            <FlaskConical size={13} />
            <span>Eval</span>
            <span
              className={`mono-num ${
                evalSummary.amount > 0 ? 'tone-pos' : evalSummary.amount < 0 ? 'tone-neg' : 'muted'
              }`}
            >
              {evalSummary.conflict
                ? `${evalSummary.count}`
                : formatSignedCurrency(evalSummary.amount, evalSummary.currency, privacyMode)}
            </span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mono-num muted" style={{ fontSize: '0.74rem' }}>
            Synced {lastSyncedLabel}
          </span>
          <Link to="/analytics" className="btn btn-secondary btn-sm">
            <span>Truth &amp; Edge Hub</span>
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {error && <div className="desk-alert error">{error}</div>}

      {dashboard?.currencyConflict && (
        <div className="desk-alert warning">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Aggregated accounts use multiple currencies ({dashboard.currencies.join(', ')}). Per
            BR-012, monetary totals are split by currency below; equity chart switches to R-Multiple.
          </span>
        </div>
      )}

      {dashboard?.riskStatus?.warnings?.length > 0 && (
        <div className="desk-alert warning">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong>Risk Guardrail Notice (BR-019):</strong>{' '}
            {dashboard.riskStatus.warnings.map((w) => w.message).join(' · ')}{' '}
            <span className="muted">({dashboard.riskStatus.disclaimer})</span>
          </span>
        </div>
      )}

      {/* Executive Split Masthead: Meridian Navy Contrast Hero + Desk Health & Telemetry */}
      <section className="dash-masthead fx-zone-navy fx-grid-bg" aria-label="Portfolio performance masthead">
        <EquityCanvasPanel
          usdPoints={heroEquityPoints}
          rPoints={rPoints}
          netNum={netNum}
          netR={totalR}
          maxDrawdownAmount={dashboard?.drawdown?.maxDrawdownAmount ?? null}
          currency={currency}
          formattedNet={netPnlDisplay}
          hasCurrencyConflict={hasConflict}
          privacyMode={privacyMode}
          loading={loading && !dashboard}
        />

        <aside className="dash-masthead-telemetry" aria-label="Desk health and execution ratios">
          <div className="dash-score-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <MiniWinRateArc winRate={winRateNum} size={46} />
              <div>
                <span className="fx-eyebrow">Desk Edge Score</span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
                  <strong className="mono-num" style={{ fontSize: '1.35rem' }}>
                    {deskScore.score}
                  </strong>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    / 100 · {deskScore.label}
                  </span>
                </div>
              </div>
            </div>
            <span className="tag tag-info">
              <ShieldCheck size={11} />
              <span>{winRateDisplay} WR</span>
            </span>
          </div>

          <div className="dash-telemetry-grid">
            <div className="dash-telemetry-cell">
              <span className="metric-label">Profit Factor</span>
              <strong className="mono-num" style={{ fontSize: '1.08rem' }}>
                {loading && !dashboard ? '—' : profitFactorDisplay}
              </strong>
              <span className="muted" style={{ fontSize: '0.7rem' }}>
                {winningTrades}W / {losingTrades}L
              </span>
            </div>

            <div className="dash-telemetry-cell">
              <span className="metric-label">Expectancy</span>
              <strong
                className={`mono-num ${
                  !hasConflict && expectancyNum > 0
                    ? 'tone-pos'
                    : !hasConflict && expectancyNum < 0
                      ? 'tone-neg'
                      : ''
                }`}
                style={{ fontSize: '1.08rem' }}
              >
                {loading && !dashboard ? '—' : expectancyDisplay}
              </strong>
              <span className="muted" style={{ fontSize: '0.7rem' }}>
                Per closed trade
              </span>
            </div>

            <div className="dash-telemetry-cell">
              <span className="metric-label">Win Streak</span>
              <strong className="mono-num" style={{ fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Flame size={14} className="tone-caution" />
                <span>{winStreak}W</span>
              </strong>
              <span className="muted" style={{ fontSize: '0.7rem' }}>
                {activeTradeCount} total · {dashboard?.openTradesCount ?? 0} open
              </span>
            </div>

            <div className="dash-telemetry-cell">
              <span className="metric-label">Avg Win / Loss</span>
              <strong className="mono-num" style={{ fontSize: '0.88rem' }}>
                {hasConflict
                  ? 'Multi-CCY'
                  : privacyMode
                    ? '•••• / ••••'
                    : `${formatSignedCurrency(avgWinNum, currency)} / ${formatCurrencyAmount(avgLossNum, currency)}`}
              </strong>
              <span className="muted" style={{ fontSize: '0.7rem' }}>
                Payoff profile
              </span>
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 5 }}>
              <span className="muted">Execution Split ({totalClosed} closed)</span>
              <span className="mono-num">
                <span className="tone-pos">{winningTrades}W</span> · <span className="tone-neg">{losingTrades}L</span>
              </span>
            </div>
            <div className="dash-wl-bar" aria-hidden="true">
              <div
                className="dash-wl-win"
                style={{
                  width: `${
                    winningTrades + losingTrades > 0
                      ? (winningTrades / (winningTrades + losingTrades)) * 100
                      : 50
                  }%`,
                }}
              />
              <div
                className="dash-wl-loss"
                style={{
                  width: `${
                    winningTrades + losingTrades > 0
                      ? (losingTrades / (winningTrades + losingTrades)) * 100
                      : 50
                  }%`,
                }}
              />
            </div>
          </div>
        </aside>
      </section>

      {/* BR-012 Currency Breakdown when conflicted */}
      {dashboard?.currencyConflict && dashboard?.byCurrency && (
        <section className="panel">
          <div className="panel-head">
            <span className="panel-title">Currency-Separated Performance (BR-012)</span>
            <span className="tag tag-caution">Mixed Currencies</span>
          </div>
          <div className="ledger-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Currency</th>
                  <th className="num">Accounts</th>
                  <th className="num">Current Balance</th>
                  <th className="num">Net P/L</th>
                  <th className="num">Win Rate</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(dashboard.byCurrency).map((entry) => (
                  <tr key={entry.currency}>
                    <td><strong>{entry.currency}</strong></td>
                    <td className="num mono-num">{entry.accountCount}</td>
                    <td className="num mono-num">
                      {privacyMode ? '••••••' : formatCurrencyAmount(entry.metrics.currentBalance, entry.currency)}
                    </td>
                    <td
                      className={`num mono-num ${
                        Number(entry.metrics.netProfitLoss) >= 0 ? 'tone-pos' : 'tone-neg'
                      }`}
                    >
                      {formatSignedCurrency(entry.metrics.netProfitLoss, entry.currency, privacyMode)}
                    </td>
                    <td className="num mono-num">
                      {entry.metrics.winRate !== null ? `${entry.metrics.winRate}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Middle Split: Monthly Consistency Calendar + Scoped Guardrails / Account Book */}
      <div className="dash-split-secondary">
        <div style={{ minWidth: 0 }}>
          <MonthlyTradingCalendar
            year={calMonthDate.year}
            month={calMonthDate.month}
            onChangeMonth={(nextYear, nextMonth) =>
              setCalMonthDate({ year: nextYear, month: nextMonth })
            }
            calendarData={calendarData}
            loading={calendarLoading}
            error={calendarError}
            fallbackCurrency={currency}
            selectedAccountId={selectedAccountId}
            scopedAccountIds={
              scopedCategoryAccounts ? scopedCategoryAccounts.map((a) => a.id) : null
            }
            fallbackTrades={closedTradesForHero}
          />
        </div>

        <aside className="panel" style={{ display: 'flex', flexDirection: 'column' }} aria-label="Account and risk guardrails">
          <div className="panel-head">
            <span className="panel-title">
              {isSelectedProp && selectedAccount
                ? 'Prop Lifecycle & Guardrails'
                : 'Active Books & Telemetry'}
            </span>
            {isSelectedProp && selectedAccount ? (
              <span
                className={`tag ${
                  selectedAccount.status === 'FAILED'
                    ? 'tag-loss'
                    : selectedAccount.accountType === 'PROP_FUNDED'
                      ? 'tag-caution'
                      : 'tag-info'
                }`}
              >
                {getPropPhaseBadgeLabel(selectedAccount)}
              </span>
            ) : (
              <Link to="/accounts" className="panel-subtitle">
                Manage Books →
              </Link>
            )}
          </div>

          {isSelectedProp && selectedAccount ? (
            <div style={{ padding: 14, flex: 1 }}>
              <PropLifecyclePanel
                account={selectedAccount}
                evaluation={selectedPropEvaluation}
                onResetChallenge={handleResetPropChallenge}
                resetting={resettingProp}
                compact
              />
            </div>
          ) : rosterAccounts.length === 0 ? (
            <div className="desk-empty">
              <div className="desk-empty-title">No accounts in this scope</div>
              <div className="desk-empty-desc">
                Create a Live, Demo, or Prop Firm account to track equity and risk limits.
              </div>
              <Link to="/accounts" className="btn btn-secondary btn-sm">
                Go to Accounts
              </Link>
            </div>
          ) : (
            <div className="dash-account-mini-list">
              {rosterAccounts.slice(0, 6).map((acc) => {
                const accPnl = Number(acc.netProfitLoss || 0);
                const isSelected = selectedAccountId === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    className={`dash-account-mini-row ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      setCategoryFilter(null);
                      setSelectedAccountId(isSelected ? AGGREGATED_ACCOUNT_MODE : acc.id);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <BrandLogo
                        name={
                          acc.brokerOrFirmName ||
                          (acc.accountType === 'LIVE' || acc.accountType === 'DEMO'
                            ? 'LIVE_ACCOUNT'
                            : 'PROP_ACCOUNT')
                        }
                        size={22}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {acc.accountName}
                        </div>
                        <div className="muted" style={{ fontSize: '0.72rem' }}>
                          {formatAccountTypeLabel(acc.accountType)}
                          {(acc.accountType === 'PROP_CHALLENGE' ||
                            acc.accountType === 'PROP_FUNDED') &&
                          acc.propFirmRules
                            ? ` · ${getPropPhaseBadgeLabel(acc)}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="mono-num" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                        {privacyMode ? '••••••' : formatCurrencyAmount(acc.currentBalance, acc.currency)}
                      </div>
                      <div
                        className={`mono-num ${
                          accPnl > 0 ? 'tone-pos' : accPnl < 0 ? 'tone-neg' : 'muted'
                        }`}
                        style={{ fontSize: '0.72rem' }}
                      >
                        {formatSignedCurrency(accPnl, acc.currency, privacyMode)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!isSelectedProp && closedTradesForHero.length > 0 && (() => {
            const byPair = new Map();
            for (const t of closedTradesForHero) {
              const pairKey = String(t.pair || 'OTHER').toUpperCase();
              const cur = byPair.get(pairKey) || { pair: pairKey, net: 0, wins: 0, total: 0 };
              const pnl = Number(t.netResult || 0);
              cur.net += pnl;
              cur.total += 1;
              if (pnl > 0) cur.wins += 1;
              byPair.set(pairKey, cur);
            }
            const topPairs = Array.from(byPair.values())
              .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
              .slice(0, 4);
            const maxAbs = Math.max(1, ...topPairs.map((p) => Math.abs(p.net)));
            return (
              <div className="dash-edge-divider">
                <div className="dash-edge-head">
                  <span>Instrument Edge Pulse</span>
                  <Link to="/analytics" style={{ color: 'var(--accent-primary)' }}>
                    Full Analytics →
                  </Link>
                </div>
                <div className="dash-edge-list">
                  {topPairs.map((item, idx) => {
                    const wr = item.total > 0 ? Math.round((item.wins / item.total) * 100) : 0;
                    const barW = Math.max(10, Math.round((Math.abs(item.net) / maxAbs) * 100));
                    const barColor =
                      item.net >= 0
                        ? SERIES_PALETTE[idx % SERIES_PALETTE.length]
                        : 'var(--signal-loss)';
                    return (
                      <div key={item.pair} className="dash-edge-row">
                        <div style={{ minWidth: 0 }}>
                          <div className="dash-edge-meta">
                            <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{item.pair}</span>
                            <span className="muted mono-num" style={{ fontSize: '0.7rem' }}>
                              {item.total}T · {wr}% WR
                            </span>
                          </div>
                          <div className="dash-edge-bar">
                            <span
                              style={{
                                width: `${barW}%`,
                                background: barColor,
                              }}
                            />
                          </div>
                        </div>
                        <span
                          className={`mono-num ${item.net > 0 ? 'tone-pos' : item.net < 0 ? 'tone-neg' : 'muted'}`}
                          style={{ fontSize: '0.78rem', fontWeight: 600 }}
                        >
                          {hasConflict
                            ? `${item.total}T`
                            : formatSignedCurrency(item.net, currency, privacyMode)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </aside>
      </div>

      {/* Bottom Execution Ticker */}
      <section className="panel" style={{ display: 'flex', flexDirection: 'column' }} aria-label="Recent executions">
        <div className="panel-head">
          <div>
            <span className="panel-title">Recent Executions</span>
            <span className="panel-subtitle" style={{ marginLeft: 8 }}>
              Click any row to inspect fills, psychology &amp; screenshots
            </span>
          </div>
          <Link to="/journal" className="panel-subtitle">
            Open Full Ledger →
          </Link>
        </div>

        {recentExecutions.length === 0 ? (
          <div className="desk-empty">
            <div className="desk-empty-icon">
              <BookOpen size={16} />
            </div>
            <div className="desk-empty-title">No executions recorded yet</div>
            <div className="desk-empty-desc">
              Press <span className="mono-num">N</span> or use <strong>Log Trade</strong> in the
              topbar to record your first setup.
            </div>
          </div>
        ) : (
          <>
          <div className="ledger-wrap ledger-desktop-table">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Account</th>
                  <th>Side</th>
                  <th>Model</th>
                  <th>Date</th>
                  <th className="num">RR</th>
                  <th className="num">Net P/L</th>
                </tr>
              </thead>
              <tbody>
                {recentExecutions.map((t) => {
                  const upperPos = String(t.position || '').toUpperCase();
                  const isLong = upperPos === 'BUY' || upperPos === 'LONG';
                  const pnlVal = Number(t.netResult || 0);
                  const rVal = t.rMultiple !== null && t.rMultiple !== undefined ? Number(t.rMultiple) : null;
                  const tCcy = t.currency || t.accountCurrency || currency;

                  return (
                    <tr
                      key={t.id}
                      className={`ledger-row ${inspectedTrade?.id === t.id ? 'active' : ''}`}
                      onClick={() => setInspectedTrade(t)}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <SymbolIcon symbol={t.pair} size={18} />
                          <strong className="mono-num" style={{ fontSize: '0.82rem' }}>
                            {String(t.pair || '').toUpperCase()}
                          </strong>
                        </div>
                      </td>
                      <td className="muted" style={{ fontSize: '0.78rem' }}>
                        {t.accountName || accountsMap.get(t.accountId)?.accountName || 'Account'}
                      </td>
                      <td>
                        <span className={`tag ${isLong ? 'tag-info' : 'tag-terracotta'}`}>
                          {isLong ? 'LONG' : 'SHORT'}
                        </span>
                      </td>
                      <td className="muted" style={{ fontSize: '0.78rem' }}>
                        {t.strategyName || '—'}
                      </td>
                      <td className="mono-num muted" style={{ fontSize: '0.76rem' }}>
                        {String(t.tradeDate || '').slice(0, 10)}
                      </td>
                      <td
                        className={`num mono-num ${
                          rVal > 0 ? 'tone-pos' : rVal < 0 ? 'tone-neg' : 'muted'
                        }`}
                      >
                        {rVal !== null && Number.isFinite(rVal)
                          ? `${rVal > 0 ? '+' : ''}${rVal.toFixed(1)}R`
                          : '—'}
                      </td>
                      <td
                        className={`num mono-num ${
                          pnlVal > 0 ? 'tone-pos' : pnlVal < 0 ? 'tone-neg' : 'muted'
                        }`}
                        style={{ fontWeight: 600 }}
                      >
                        {t.status === 'OPEN'
                          ? 'OPEN'
                          : t.outcome === 'MISSED'
                            ? 'MISSED'
                            : formatSignedCurrency(pnlVal, tCcy, privacyMode)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ledger-mobile-list">
            {recentExecutions.map((t) => {
              const upperPos = String(t.position || '').toUpperCase();
              const isLong = upperPos === 'BUY' || upperPos === 'LONG';
              const pnlVal = Number(t.netResult || 0);
              const rVal = t.rMultiple !== null && t.rMultiple !== undefined ? Number(t.rMultiple) : null;
              const tCcy = t.currency || t.accountCurrency || currency;
              return (
                <div
                  key={`mob-${t.id}`}
                  className="ledger-mobile-item"
                  onClick={() => setInspectedTrade(t)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <SymbolIcon symbol={t.pair} size={22} />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong className="mono-num">{String(t.pair || '').toUpperCase()}</strong>
                        <span className={`tag ${isLong ? 'tag-info' : 'tag-terracotta'}`}>
                          {isLong ? 'LONG' : 'SHORT'}
                        </span>
                      </div>
                      <div className="muted" style={{ fontSize: '0.73rem', marginTop: 2 }}>
                        {String(t.tradeDate || '').slice(0, 10)} · {t.strategyName || 'No model'}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div
                      className={`mono-num ${
                        pnlVal > 0 ? 'tone-pos' : pnlVal < 0 ? 'tone-neg' : 'muted'
                      }`}
                      style={{ fontWeight: 600, fontSize: '0.88rem' }}
                    >
                      {t.status === 'OPEN'
                        ? 'OPEN'
                        : t.outcome === 'MISSED'
                          ? 'MISSED'
                          : formatSignedCurrency(pnlVal, tCcy, privacyMode)}
                    </div>
                    <div className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                      {rVal !== null && Number.isFinite(rVal)
                        ? `${rVal > 0 ? '+' : ''}${rVal.toFixed(1)}R`
                        : '—'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </>
        )}
      </section>

      {inspectedTrade && (
        <TradeDetailModal
          trade={inspectedTrade}
          account={accountsMap.get(inspectedTrade.accountId) || null}
          onClose={() => setInspectedTrade(null)}
          onEdit={(t) => {
            setInspectedTrade(null);
            setEditingTrade(t);
          }}
          onDelete={(t) => setConfirmDeleteTrade(t)}
          hasPrev={inspectedIdx > 0}
          hasNext={inspectedIdx >= 0 && inspectedIdx < recentExecutions.length - 1}
          onPrev={() =>
            inspectedIdx > 0 && setInspectedTrade(recentExecutions[inspectedIdx - 1])
          }
          onNext={() =>
            inspectedIdx >= 0 &&
            inspectedIdx < recentExecutions.length - 1 &&
            setInspectedTrade(recentExecutions[inspectedIdx + 1])
          }
        />
      )}

      {editingTrade && (
        <TradeFormModal
          trade={editingTrade}
          accounts={accounts}
          strategies={strategies}
          defaultAccountId={selectedAccountId}
          onClose={() => setEditingTrade(null)}
          onSave={handleSaveEditedTrade}
        />
      )}

      {confirmDeleteTrade && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Trade Deletion"
        >
          <div className="panel panel-pad" style={{ maxWidth: 420, width: '100%' }}>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Delete Trade?</h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 16 }}>
              Permanently delete{' '}
              <strong>
                {confirmDeleteTrade.pair} ({confirmDeleteTrade.position})
              </strong>{' '}
              from {String(confirmDeleteTrade.tradeDate).slice(0, 10)}? Account balances and
              analytics will recalculate automatically.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDeleteTrade(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmedDelete}
              >
                Delete Trade
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
