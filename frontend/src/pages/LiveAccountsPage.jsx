import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Eye,
  EyeOff,
  Landmark,
  ShieldCheck,
  Snowflake,
  Trash2,
  Trophy,
} from 'lucide-react';
import { liveAccountsApi } from '../api/liveAccounts.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import AccountFormModal from '../components/AccountFormModal.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import {
  AccountMiniSparkline,
  CapitalHealthBars,
  EquityVsDepositsChart,
  LiveCapitalAllocationDonut,
  MonthlyReturnHeatmap,
} from '../components/liveAccounts/LiveCommandCharts.jsx';
import LiveAccountCockpitModal from '../components/liveAccounts/LiveAccountCockpitModal.jsx';
import CashflowQuickModal from '../components/liveAccounts/CashflowQuickModal.jsx';
import {
  clampPercent,
  displayMoney,
  formatSignedPct,
} from '../components/liveAccounts/liveDisplayUtils.js';
import { formatAccountTypeLabel } from '../utils/formatters.js';

const PRIVACY_STORAGE_KEY = 'forex_journal_privacy_mode';

const FILTER_TABS = [
  { id: 'ALL', label: 'All Accounts' },
  { id: 'LIVE', label: 'Live' },
  { id: 'DEMO', label: 'Demo' },
  { id: 'CASHFLOWS', label: 'Deposits & Withdrawals' },
];

const HEALTH_PILLS = {
  HEALTHY: { label: 'HEALTHY', cls: 'badge-profit', Icon: ShieldCheck },
  CAUTION: { label: 'CAUTION', cls: 'badge-warning', Icon: AlertTriangle },
  AT_LIMIT: { label: 'AT LIMIT', cls: 'badge-loss', Icon: AlertOctagon },
  COOL_OFF: { label: 'COOL-OFF', cls: 'badge-danger', Icon: Snowflake },
};

function readInitialPrivacy() {
  try {
    return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function LiveAccountsPage() {
  const {
    accounts: contextAccounts,
    selectedAccountId,
    selectedAccount,
    setSelectedAccountId,
    createAccount,
    updateAccount,
    archiveAccount,
    deleteAccount,
    refreshAccounts,
  } = useAccounts();

  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'LIVE' | 'DEMO' | 'CASHFLOWS'
  const [chartMode, setChartMode] = useState('EQUITY'); // 'EQUITY' | 'HEATMAP' | 'ALLOCATION'
  const [showArchived, setShowArchived] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(readInitialPrivacy);

  const [commandData, setCommandData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  const [modalState, setModalState] = useState({ open: false, account: null, tab: 'general' });
  const [cockpitState, setCockpitState] = useState({ accountId: null, initialTab: 'OVERVIEW' });
  const [cashflowModal, setCashflowModal] = useState({ open: false, accountId: null });
  const [deleteConfirmAccount, setDeleteConfirmAccount] = useState(null);

  const loadCommandCenter = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiScope =
        activeTab === 'LIVE' ? 'LIVE' : activeTab === 'DEMO' ? 'DEMO' : 'ALL_PERSONAL';
      const res = await liveAccountsApi.getCommandCenter({
        scope: apiScope,
        includeArchived: showArchived ? 'true' : 'false',
      });
      setCommandData(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load Live Tracker.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, showArchived]);

  useEffect(() => {
    loadCommandCenter();
  }, [loadCommandCenter]);

  useEffect(() => {
    function handleTradeSaved() {
      loadCommandCenter();
    }
    window.addEventListener('forex-journal:trade-saved', handleTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleTradeSaved);
  }, [loadCommandCenter]);

  function togglePrivacyMode() {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PRIVACY_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    function handlePrivacyChanged(e) {
      setPrivacyMode(Boolean(e.detail));
    }
    window.addEventListener('forex-journal:privacy-changed', handlePrivacyChanged);
    return () => window.removeEventListener('forex-journal:privacy-changed', handlePrivacyChanged);
  }, []);

  const allPersonalAccounts = useMemo(() => commandData?.accounts || [], [commandData]);
  const summary = commandData?.summary || {};
  const currencyConflict = Boolean(commandData?.currencyConflict);
  const currency = commandData?.currency || 'USD';
  const byCurrency = commandData?.byCurrency || {};
  const equityVsDepositsSeries = commandData?.equityVsDepositsSeries || [];
  const monthlyHeatmap = commandData?.monthlyHeatmap || [];
  const cashflows = commandData?.cashflows || [];

  const scopedAccounts = useMemo(() => {
    const isSelectedPersonal =
      selectedAccount &&
      (selectedAccount.accountType === 'LIVE' || selectedAccount.accountType === 'DEMO');
    if (selectedAccountId !== AGGREGATED_ACCOUNT_MODE && isSelectedPersonal) {
      return allPersonalAccounts.filter((a) => a.accountId === selectedAccountId);
    }
    return allPersonalAccounts;
  }, [allPersonalAccounts, selectedAccountId, selectedAccount]);

  const filteredAccounts = useMemo(() => {
    if (activeTab === 'LIVE') return scopedAccounts.filter((a) => a.accountType === 'LIVE');
    if (activeTab === 'DEMO') return scopedAccounts.filter((a) => a.accountType === 'DEMO');
    return scopedAccounts;
  }, [scopedAccounts, activeTab]);

  const contextAccountsById = useMemo(() => {
    const map = new Map();
    for (const acc of contextAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [contextAccounts]);

  async function handleSaveAccountModal(payload) {
    if (modalState.account) {
      await updateAccount(modalState.account.id || modalState.account.accountId, payload);
    } else {
      await createAccount(payload);
    }
    await loadCommandCenter();
  }

  async function handleArchiveAccount(account) {
    setActionError(null);
    try {
      await archiveAccount(account.accountId);
      await loadCommandCenter();
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function handleDeleteAccount(account, confirmWithTrades = false) {
    setActionError(null);
    try {
      await deleteAccount(account.accountId, confirmWithTrades);
      setDeleteConfirmAccount(null);
      if (cockpitState.accountId === account.accountId) {
        setCockpitState({ accountId: null, initialTab: 'OVERVIEW' });
      }
      await loadCommandCenter();
    } catch (err) {
      if (err.code === 'ACCOUNT_HAS_TRADES' && !confirmWithTrades) {
        setDeleteConfirmAccount({
          account,
          tradeCount: err.details?.tradeCount || 0,
        });
      } else {
        setActionError(err.message);
      }
    }
  }

  async function handleSaveQuickCashflow(accountId, body) {
    await liveAccountsApi.createCashflow(accountId, body);
    await Promise.all([refreshAccounts(), loadCommandCenter()]);
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
  }

  async function handleDeleteCashflow(cashflowId) {
    setActionError(null);
    try {
      await liveAccountsApi.deleteCashflow(cashflowId);
      await Promise.all([refreshAccounts(), loadCommandCenter()]);
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setActionError(err.message || 'Failed to delete cashflow.');
    }
  }

  async function handleCockpitMutated() {
    await Promise.all([refreshAccounts(), loadCommandCenter()]);
  }

  const netTradingPnl = Number(summary.combinedNetTradingPnl ?? 0);
  const twrPct = Number(summary.timeWeightedReturnPercent ?? 0);
  const brokerFees = summary.brokerFees || {};

  const curveStats = useMemo(() => {
    if (!equityVsDepositsSeries || equityVsDepositsSeries.length === 0) {
      return { peakEquity: 0, latestDdPct: 0, latestDdAmount: 0 };
    }
    let peak = 0;
    for (const pt of equityVsDepositsSeries) {
      const eq = Number(pt.equity ?? 0);
      if (eq > peak) peak = eq;
    }
    const latestEq = Number(equityVsDepositsSeries[equityVsDepositsSeries.length - 1]?.equity ?? 0);
    const ddAmt = Math.max(0, peak - latestEq);
    const ddPct = peak > 0 ? Math.round((ddAmt / peak) * 10000) / 100 : 0;
    return { peakEquity: peak, latestDdPct: ddPct, latestDdAmount: ddAmt };
  }, [equityVsDepositsSeries]);

  return (
    <div className="dash-cockpit">
      {/* Personal Capital Treasury Masthead */}
      <header className="fx-module-banner is-capital fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-capital)' }}>
            Personal Capital Treasury
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Self-Funded Equity, Cashflows &amp; TWR
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Isolates deposits and withdrawals from true trading performance, tracking House Money
            principal recovery, broker fee drag, and growth milestones.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 185 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', marginBottom: 4 }}>
              <span className="muted">Principal Recovery</span>
              <span className="mono-num">
                {summary.isHouseMoney ? '100% House Money' : `${summary.principalRecoveryPercent ?? 0}%`}
              </span>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${summary.isHouseMoney ? 'caution' : ''}`}
                style={{ width: `${clampPercent(summary.isHouseMoney ? 100 : summary.principalRecoveryPercent ?? 0)}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setModalState({ open: true, account: null, tab: 'general' })}
          >
            + Add Account
          </button>
        </div>
      </header>

      {/* 1. Filter & Action Bar */}
      <section className="ledger-filter-bar" aria-label="Personal capital controls">
        <div className="ledger-filter-group">
          <div className="seg-control" role="tablist" aria-label="Personal account scope">
            {FILTER_TABS.map((tab) => (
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

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            <span>Show archived</span>
          </label>
        </div>

        <div className="ledger-filter-group">
          <button
            type="button"
            className={`btn btn-sm ${privacyMode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={togglePrivacyMode}
            aria-pressed={privacyMode}
            title={privacyMode ? 'Show Amounts' : 'Hide Dollar Amounts'}
          >
            {privacyMode ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>{privacyMode ? 'Amounts Hidden' : 'Hide Amounts'}</span>
          </button>

          {allPersonalAccounts.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setCashflowModal({
                  open: true,
                  accountId: allPersonalAccounts[0]?.accountId || null,
                })
              }
            >
              + Deposit / Withdraw
            </button>
          )}
        </div>
      </section>

      {(error || actionError) && <div className="desk-alert error">{error || actionError}</div>}

      {currencyConflict && (
        <div className="desk-alert warning">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Multiple currencies detected — totals are separated by currency:
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              {Object.values(byCurrency).map((grp) => (
                <span key={grp.currency} className="tag mono-num">
                  {grp.currency} ({grp.accountCount}):{' '}
                  {displayMoney(grp.combinedCurrentBalance, grp.currency, privacyMode)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {loading && !commandData ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Loading Personal Capital Tracker…</div>
        </div>
      ) : (
        <>
          {/* 2. Asymmetric Capital Summary Ribbon */}
          <section className="cap-summary-ribbon" aria-label="Personal capital metrics">
            <div className="cap-summary-card is-hero">
              <span className="metric-label">Total Personal Balance</span>
              <strong className="metric-value fx-editorial" style={{ fontSize: '1.65rem' }}>
                {currencyConflict
                  ? 'Mixed'
                  : displayMoney(summary.combinedCurrentBalance ?? 0, currency, privacyMode, {
                      compact: true,
                    })}
              </strong>
              <span className="metric-sub mono-num">
                {summary.liveAccountCount ?? 0} Live · {summary.demoAccountCount ?? 0} Demo
              </span>
            </div>

            <div className="cap-summary-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="metric-label">Trading Profit</span>
                <span className={`tag mono-num ${twrPct >= 0 ? 'tag-profit' : 'tag-loss'}`}>
                  {formatSignedPct(twrPct)}
                </span>
              </div>
              <strong
                className={`metric-value ${
                  !currencyConflict && netTradingPnl > 0
                    ? 'tone-pos'
                    : !currencyConflict && netTradingPnl < 0
                      ? 'tone-neg'
                      : ''
                }`}
              >
                {currencyConflict
                  ? 'Mixed'
                  : displayMoney(netTradingPnl, currency, privacyMode, {
                      compact: true,
                      signed: netTradingPnl !== 0,
                    })}
              </strong>
              <span className="metric-sub">Excludes deposits &amp; withdrawals</span>
            </div>

            <div className="cap-summary-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="metric-label">Net Invested</span>
                {summary.isHouseMoney ? (
                  <span className="tag tag-caution">
                    <Trophy size={11} />
                    <span>House Money</span>
                  </span>
                ) : (
                  <span className="tag tag-info mono-num">
                    {summary.principalRecoveryPercent ?? 0}% back
                  </span>
                )}
              </div>
              <strong className="metric-value">
                {currencyConflict
                  ? 'Mixed'
                  : displayMoney(summary.netCapitalInvested ?? 0, currency, privacyMode, {
                      compact: true,
                    })}
              </strong>
              <span className="metric-sub mono-num">
                In {displayMoney(summary.totalDeposited ?? 0, currency, privacyMode)} · Out{' '}
                {displayMoney(summary.totalWithdrawn ?? 0, currency, privacyMode)}
              </span>
            </div>

            <div className="cap-summary-card">
              <span className="metric-label">Broker Fees</span>
              <strong className="metric-value tone-neg">
                {currencyConflict
                  ? 'Mixed'
                  : displayMoney(brokerFees.totalFees ?? 0, currency, privacyMode, {
                      compact: true,
                    })}
              </strong>
              <span className="metric-sub mono-num">
                {brokerFees.feeDragPercent ?? 0}% of trading profit
              </span>
            </div>
          </section>

          {/* 3. Two-Column Personal Treasury Studio (or Full-Width Cashflows Ledger) */}
          {activeTab === 'CASHFLOWS' ? (
            <section className="panel">
              <div className="panel-head">
                <span className="panel-title">Deposits &amp; Withdrawals Ledger</span>
                <span className="tag">{cashflows.length}</span>
              </div>
              {cashflows.length === 0 ? (
                <div className="desk-empty">
                  <div className="desk-empty-icon">
                    <Landmark size={18} />
                  </div>
                  <div className="desk-empty-title">No cashflows recorded yet</div>
                  <div className="desk-empty-desc">
                    Log a deposit or withdrawal to isolate pure trading P&amp;L from capital transfers.
                  </div>
                </div>
              ) : (
                <>
                  <div className="ledger-desktop-table">
                    <div className="ledger-wrap">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Account</th>
                            <th>Type</th>
                            <th className="num">Amount</th>
                            <th>Method</th>
                            <th>Notes</th>
                            <th className="num" />
                          </tr>
                        </thead>
                        <tbody>
                          {cashflows.map((cf) => {
                            const isDep = cf.flowType === 'DEPOSIT';
                            const isWdr = cf.flowType === 'WITHDRAWAL';
                            return (
                              <tr key={cf.id}>
                                <td className="mono-num">{cf.flowDate}</td>
                                <td>
                                  <strong>{cf.accountName}</strong>
                                </td>
                                <td>
                                  <span
                                    className={`tag ${
                                      isDep ? 'tag-info' : isWdr ? 'tag-profit' : ''
                                    }`}
                                  >
                                    {cf.flowType}
                                  </span>
                                </td>
                                <td
                                  className={`num mono-num ${
                                    isWdr ? 'tone-pos' : cf.amount < 0 ? 'tone-neg' : ''
                                  }`}
                                  style={{ fontWeight: 600 }}
                                >
                                  {isDep ? '+' : isWdr ? '-' : cf.amount > 0 ? '+' : ''}
                                  {displayMoney(Math.abs(cf.amount), cf.currency, privacyMode)}
                                </td>
                                <td>{cf.method || '—'}</td>
                                <td className="muted">{cf.notes || '—'}</td>
                                <td className="num">
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => handleDeleteCashflow(cf.id)}
                                    title="Delete cashflow"
                                    aria-label="Delete cashflow"
                                  >
                                    <Trash2 size={14} aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="ledger-mobile-list" style={{ padding: '0 14px 14px' }}>
                    {cashflows.map((cf) => {
                      const isDep = cf.flowType === 'DEPOSIT';
                      const isWdr = cf.flowType === 'WITHDRAWAL';
                      return (
                        <div key={cf.id} className="ledger-mobile-card">
                          <div className="ledger-mobile-head">
                            <div>
                              <strong>{cf.accountName}</strong>
                              <div className="muted mono-num" style={{ fontSize: '0.72rem' }}>
                                {cf.flowDate} · {cf.method || 'Transfer'}
                              </div>
                            </div>
                            <strong
                              className={`mono-num ${
                                isWdr ? 'tone-pos' : cf.amount < 0 ? 'tone-neg' : ''
                              }`}
                            >
                              {isDep ? '+' : isWdr ? '-' : cf.amount > 0 ? '+' : ''}
                              {displayMoney(Math.abs(cf.amount), cf.currency, privacyMode)}
                            </strong>
                          </div>
                          <div className="ledger-mobile-meta">
                            <span className={`tag ${isDep ? 'tag-info' : isWdr ? 'tag-profit' : ''}`}>
                              {cf.flowType}
                            </span>
                            {cf.notes && (
                              <span className="muted" style={{ fontSize: '0.74rem' }}>
                                {cf.notes}
                              </span>
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDeleteCashflow(cf.id)}
                              aria-label="Delete cashflow"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          ) : (
            <div className="cap-treasury-grid">
              {/* Left Column: Equity / Heatmap / Allocation Analytics Panel */}
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">
                      {chartMode === 'EQUITY'
                        ? 'Account Growth Over Time'
                        : chartMode === 'HEATMAP'
                          ? 'Monthly Results'
                          : 'Capital Allocation'}
                    </div>
                    <div className="panel-subtitle">
                      {chartMode === 'EQUITY'
                        ? 'Balance vs. net capital invested and peak high-water mark'
                        : chartMode === 'HEATMAP'
                          ? 'Monthly return percentage and closed trading profit'
                          : 'Balance split across Live, House Money & Demo accounts'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {chartMode === 'EQUITY' && !currencyConflict && equityVsDepositsSeries.length > 1 && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <span className="tag mono-num">
                          Peak {displayMoney(curveStats.peakEquity, currency, privacyMode, { compact: true })}
                        </span>
                        <span className={`tag mono-num ${curveStats.latestDdPct > 0 ? 'tag-loss' : 'tag-profit'}`}>
                          {curveStats.latestDdPct > 0
                            ? `-${curveStats.latestDdPct}% Below High`
                            : 'At High'}
                        </span>
                      </div>
                    )}

                    <div className="seg-control">
                      <button
                        type="button"
                        className={`seg-btn ${chartMode === 'EQUITY' ? 'active' : ''}`}
                        onClick={() => setChartMode('EQUITY')}
                      >
                        Growth Chart
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${chartMode === 'HEATMAP' ? 'active' : ''}`}
                        onClick={() => setChartMode('HEATMAP')}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${chartMode === 'ALLOCATION' ? 'active' : ''}`}
                        onClick={() => setChartMode('ALLOCATION')}
                      >
                        Breakdown
                      </button>
                    </div>
                  </div>
                </div>

                <div className="panel-pad">
                  {currencyConflict ? (
                    <div className="desk-empty">
                      <div className="desk-empty-desc">
                        Filter Live or Demo above for single-currency charts.
                      </div>
                    </div>
                  ) : chartMode === 'EQUITY' ? (
                    <EquityVsDepositsChart
                      series={equityVsDepositsSeries}
                      currency={currency}
                      privacyMode={privacyMode}
                      height={320}
                    />
                  ) : chartMode === 'HEATMAP' ? (
                    <MonthlyReturnHeatmap
                      heatmap={monthlyHeatmap}
                      currency={currency}
                      privacyMode={privacyMode}
                    />
                  ) : (
                    <LiveCapitalAllocationDonut
                      accounts={allPersonalAccounts}
                      currency={currency}
                      currencyConflict={currencyConflict}
                      privacyMode={privacyMode}
                      height={230}
                    />
                  )}

                  {filteredAccounts.length > 0 && (
                    <div
                      style={{
                        marginTop: 18,
                        paddingTop: 16,
                        borderTop: '1px solid var(--border-hairline)',
                      }}
                    >
                      <CapitalHealthBars summary={summary} accounts={filteredAccounts} />
                    </div>
                  )}
                </div>
              </section>

              {/* Right Column: Personal Wealth Cards Stack */}
              <div className="cap-wealth-stack" aria-label="Personal wealth books">
                {filteredAccounts.length === 0 ? (
                  <section className="panel desk-empty">
                    <div className="desk-empty-icon">
                      <Landmark size={18} />
                    </div>
                    <div className="desk-empty-title">No Accounts In This View</div>
                    <div className="desk-empty-desc">
                      Add a personal Live or Demo account to track balance, cashflows, and risk limits.
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setModalState({ open: true, account: null, tab: 'general' })}
                    >
                      + Add Account
                    </button>
                  </section>
                ) : (
                  filteredAccounts.map((acc) => {
                    const dh = acc.drawdownAndHealth || {};
                    const gr = dh.riskGuardrails || {};
                    const cfSum = acc.cashflowsSummary || {};
                    const ret = acc.returns || {};
                    const gp = acc.goalProgress || null;
                    const healthMeta = HEALTH_PILLS[dh.healthStatus] || HEALTH_PILLS.HEALTHY;
                    const pnlNum = Number(acc.netProfitLoss || 0);
                    const ddPct = Number(dh.currentDrawdownPercent ?? 0);
                    const isSelected = selectedAccountId === acc.accountId;

                    const dailyRoomLeft =
                      gr.dailyLoss?.status !== 'UNCONFIGURED' && gr.dailyLoss?.limitAmount !== null
                        ? Math.max(
                            0,
                            Number(gr.dailyLoss.limitAmount || 0) -
                              Number(gr.dailyLoss.usedAmount || 0)
                          )
                        : null;

                    let barPct = 100;
                    let barCls = 'accent';
                    if (gp) {
                      barPct = clampPercent(gp.progressPercent);
                      barCls = gp.estimateStatus === 'GOAL_REACHED' ? 'caution' : '';
                    } else if (dh.healthStatus === 'AT_LIMIT' || dh.healthStatus === 'COOL_OFF') {
                      barPct = 100;
                      barCls = 'danger';
                    } else if (cfSum.isHouseMoney) {
                      barPct = 100;
                      barCls = 'caution';
                    }

                    const healthTagCls =
                      dh.healthStatus === 'HEALTHY'
                        ? 'tag-profit'
                        : dh.healthStatus === 'CAUTION'
                          ? 'tag-caution'
                          : 'tag-loss';

                    return (
                      <article
                        key={acc.accountId}
                        className={`cap-wealth-card ${
                          cockpitState.accountId === acc.accountId || isSelected ? 'active' : ''
                        }`}
                        onClick={() =>
                          setCockpitState({ accountId: acc.accountId, initialTab: 'OVERVIEW' })
                        }
                      >
                        <div className="cap-wealth-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <BrandLogo name={acc.brokerOrFirmName || 'LIVE_ACCOUNT'} size={28} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: '0.94rem' }}>{acc.accountName}</strong>
                                {isSelected && <span className="tag tag-info">Scoped</span>}
                              </div>
                              <div className="muted" style={{ fontSize: '0.74rem' }}>
                                {formatAccountTypeLabel(acc.accountType)}
                                {acc.brokerOrFirmName ? ` · ${acc.brokerOrFirmName}` : ''}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <AccountMiniSparkline points={acc.sparkline || []} positive={pnlNum >= 0} />
                            <span className={`tag ${healthTagCls}`}>
                              <healthMeta.Icon size={11} aria-hidden="true" />
                              <span>{healthMeta.label}</span>
                            </span>
                          </div>
                        </div>

                        <div className="cap-wealth-metrics">
                          <div>
                            <span className="label-kicker">Balance</span>
                            <strong className="mono-num" style={{ fontSize: '0.92rem' }}>
                              {displayMoney(acc.currentBalance, acc.currency, privacyMode)}
                            </strong>
                          </div>
                          <div>
                            <span className="label-kicker">Trading P/L</span>
                            <strong
                              className={`mono-num ${
                                pnlNum > 0 ? 'tone-pos' : pnlNum < 0 ? 'tone-neg' : 'muted'
                              }`}
                              style={{ fontSize: '0.92rem' }}
                            >
                              {displayMoney(acc.netProfitLoss, acc.currency, privacyMode, {
                                compact: true,
                                signed: pnlNum !== 0,
                              })}
                            </strong>
                          </div>
                          <div>
                            <span className="label-kicker">TWR Return</span>
                            <strong className="mono-num" style={{ fontSize: '0.92rem' }}>
                              {formatSignedPct(ret.timeWeightedReturnPercent)}
                            </strong>
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <span className="mono-num muted" style={{ fontSize: '0.73rem' }}>
                              {gp
                                ? `${gp.progressPercent}% of ${displayMoney(
                                    gp.targetBalance,
                                    acc.currency,
                                    privacyMode,
                                    { compact: true }
                                  )}`
                                : dailyRoomLeft !== null
                                  ? `${displayMoney(dailyRoomLeft, acc.currency, privacyMode)} daily room`
                                  : ddPct > 0
                                    ? `-${ddPct}% below high`
                                    : 'At All-Time High'}
                            </span>

                            {cfSum.isHouseMoney ? (
                              <span className="tag tag-caution">
                                <Trophy size={11} />
                                <span>House Money</span>
                              </span>
                            ) : (
                              <span className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                                {cfSum.principalRecoveryPercent ?? 0}% recovered
                              </span>
                            )}
                          </div>
                          <div className="meter-track">
                            <div className={`meter-fill ${barCls}`} style={{ width: `${barPct}%` }} />
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Account Create / Edit Modal */}
      {modalState.open && (
        <AccountFormModal
          account={modalState.account}
          initialTab={modalState.tab}
          onClose={() => setModalState({ open: false, account: null, tab: 'general' })}
          onSave={handleSaveAccountModal}
        />
      )}

      {/* Slide-Over Personal Account Cockpit */}
      {cockpitState.accountId && (
        <LiveAccountCockpitModal
          accountId={cockpitState.accountId}
          initialTab={cockpitState.initialTab}
          privacyMode={privacyMode}
          isScoped={selectedAccountId === cockpitState.accountId}
          onClose={() => setCockpitState({ accountId: null, initialTab: 'OVERVIEW' })}
          onMutated={handleCockpitMutated}
          onToggleScope={(accId) =>
            setSelectedAccountId(
              selectedAccountId === accId ? AGGREGATED_ACCOUNT_MODE : accId
            )
          }
          onEditAccount={(acc) =>
            setModalState({
              open: true,
              account: contextAccountsById.get(acc.accountId) || acc,
              tab: 'general',
            })
          }
          onEditRiskLimits={(acc) =>
            setModalState({
              open: true,
              account: contextAccountsById.get(acc.accountId) || acc,
              tab: 'risk',
            })
          }
          onArchiveAccount={handleArchiveAccount}
          onDeleteAccount={(acc) => handleDeleteAccount(acc, false)}
        />
      )}

      {/* Quick Cashflow Modal */}
      {cashflowModal.open && (
        <CashflowQuickModal
          accounts={allPersonalAccounts}
          defaultAccountId={cashflowModal.accountId}
          privacyMode={privacyMode}
          onClose={() => setCashflowModal({ open: false, accountId: null })}
          onSave={handleSaveQuickCashflow}
        />
      )}

      {/* Confirm Account Deletion Modal */}
      {deleteConfirmAccount && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Account Deletion"
        >
          <div className="panel panel-pad" style={{ maxWidth: 420, width: '100%' }}>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Confirm Permanent Deletion</h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 16 }}>
              Account <strong>{deleteConfirmAccount.account.accountName}</strong> has{' '}
              <strong>{deleteConfirmAccount.tradeCount}</strong> logged trade(s). Deleting it
              permanently removes the account and its trades.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDeleteConfirmAccount(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => handleDeleteAccount(deleteConfirmAccount.account, true)}
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
