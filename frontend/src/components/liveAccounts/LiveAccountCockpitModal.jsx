import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  ShieldCheck,
  Snowflake,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { liveAccountsApi } from '../../api/liveAccounts.js';
import BrandLogo from '../BrandLogo.jsx';
import { formatMoney } from '../analytics/chartUtils.js';
import { formatAccountTypeLabel, formatCurrencyAmount } from '../../utils/formatters.js';
import { EquityVsDepositsChart } from './LiveCommandCharts.jsx';

const HEALTH_PILLS = {
  HEALTHY: { label: 'HEALTHY', cls: 'badge-profit', Icon: ShieldCheck },
  CAUTION: { label: 'CAUTION', cls: 'badge-warning', Icon: AlertTriangle },
  AT_LIMIT: { label: 'AT LIMIT', cls: 'badge-loss', Icon: AlertOctagon },
  COOL_OFF: { label: 'COOL-OFF', cls: 'badge-danger', Icon: Snowflake },
};

const CASHFLOW_METHODS = [
  'Bank Transfer',
  'USDT / Crypto',
  'Card',
  'Broker Transfer',
  'Other',
];

function clampPct(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function maskCurrency(val, currency, privacyMode, opts) {
  if (privacyMode) return '••••••';
  if (val === null || val === undefined) return '—';
  return opts?.compact
    ? formatMoney(val, currency, opts)
    : formatCurrencyAmount(val, currency);
}

/**
 * Minimal, clean Personal Account modal.
 * Two crisp views: Overview (essential 2x2 metrics + curve) and Cashflows (deposits/withdrawals + goal).
 */
export default function LiveAccountCockpitModal({
  accountId,
  initialTab = 'OVERVIEW',
  privacyMode = false,
  isScoped = false,
  onClose,
  onMutated,
  onEditRiskLimits,
  onEditAccount,
  onToggleScope,
  onArchiveAccount,
  onDeleteAccount,
}) {
  const [tab, setTab] = useState(initialTab === 'CASHFLOWS' ? 'CASHFLOWS' : 'OVERVIEW');
  const [cockpit, setCockpit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Inline Goal state
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState('');

  // Cashflow Form state
  const [flowType, setFlowType] = useState('DEPOSIT');
  const [flowAmount, setFlowAmount] = useState('');
  const [flowDate, setFlowDate] = useState(new Date().toISOString().slice(0, 10));
  const [flowMethod, setFlowMethod] = useState('Bank Transfer');
  const [flowNotes, setFlowNotes] = useState('');
  const [savingFlow, setSavingFlow] = useState(false);
  const [flowError, setFlowError] = useState('');

  useEffect(() => {
    setTab(initialTab === 'CASHFLOWS' ? 'CASHFLOWS' : 'OVERVIEW');
  }, [initialTab, accountId]);

  const loadCockpit = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    setError('');
    try {
      const res = await liveAccountsApi.getCockpit(accountId);
      const data = res.data || null;
      setCockpit(data);
      const tb = data?.account?.targetBalance;
      setGoalInput(tb !== null && tb !== undefined ? String(tb) : '');
    } catch (err) {
      setError(err.message || 'Failed to load account.');
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    loadCockpit();
  }, [loadCockpit]);

  async function handleSaveGoal(e) {
    e.preventDefault();
    setGoalError('');
    const trimmed = goalInput.trim();
    if (!trimmed) {
      setGoalError('Enter a target balance.');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setGoalError('Must be greater than zero.');
      return;
    }
    setSavingGoal(true);
    try {
      await liveAccountsApi.updateGoal(accountId, trimmed);
      setEditingGoal(false);
      await loadCockpit();
      if (onMutated) await onMutated();
    } catch (err) {
      setGoalError(err.message || 'Could not save goal.');
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleClearGoal() {
    setGoalError('');
    setSavingGoal(true);
    try {
      await liveAccountsApi.updateGoal(accountId, null);
      setGoalInput('');
      setEditingGoal(false);
      await loadCockpit();
      if (onMutated) await onMutated();
    } catch (err) {
      setGoalError(err.message || 'Could not clear goal.');
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleAddCashflow(e) {
    e.preventDefault();
    setFlowError('');
    const num = Number(flowAmount);
    if (!Number.isFinite(num) || num === 0) {
      setFlowError('Enter a valid non-zero amount.');
      return;
    }
    if ((flowType === 'DEPOSIT' || flowType === 'WITHDRAWAL') && num <= 0) {
      setFlowError(`${flowType} must be greater than zero.`);
      return;
    }
    setSavingFlow(true);
    try {
      await liveAccountsApi.createCashflow(accountId, {
        flowType,
        amount: num,
        flowDate,
        method: flowMethod,
        notes: flowNotes.trim() || undefined,
      });
      setFlowAmount('');
      setFlowNotes('');
      await loadCockpit();
      if (onMutated) await onMutated();
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setFlowError(err.message || 'Failed to log cashflow.');
    } finally {
      setSavingFlow(false);
    }
  }

  async function handleDeleteCashflow(cashflowId) {
    setFlowError('');
    try {
      await liveAccountsApi.deleteCashflow(cashflowId);
      await loadCockpit();
      if (onMutated) await onMutated();
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setFlowError(err.message || 'Could not delete entry.');
    }
  }

  if (!accountId) return null;

  const acc = cockpit?.account || null;
  const currency = acc?.currency || 'USD';
  const dh = acc?.drawdownAndHealth || {};
  const gr = dh.riskGuardrails || {};
  const cfSum = acc?.cashflowsSummary || {};
  const ret = acc?.returns || {};
  const gp = acc?.goalProgress || null;
  const healthMeta = HEALTH_PILLS[dh.healthStatus] || HEALTH_PILLS.HEALTHY;
  const pnlNum = Number(acc?.netProfitLoss ?? 0);
  const ddPct = Number(dh.currentDrawdownPercent ?? 0);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Personal Account Details"
      onClick={onClose}
    >
      <aside
        className="drawer-panel wide"
        style={{ padding: 20, overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {loading && !acc ? (
          <div className="loading-state">Loading account...</div>
        ) : error && !acc ? (
          <div>
            <div className="alert alert-error">{error}</div>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Minimal Header */}
            <div className="prop-cockpit-header">
              <div className="account-card-identity">
                <BrandLogo name={acc.brokerOrFirmName || 'LIVE_ACCOUNT'} size={36} />
                <div>
                  <div className="actions-row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.12rem' }}>{acc.accountName}</h2>
                    <span className={`badge ${healthMeta.cls}`}>
                      <span className="inline-flex-icon">
                        <healthMeta.Icon size={12} aria-hidden="true" />
                        <span>{healthMeta.label}</span>
                      </span>
                    </span>
                  </div>
                  <p className="muted" style={{ margin: '0.16rem 0 0', fontSize: '0.8rem' }}>
                    {formatAccountTypeLabel(acc.accountType)}
                    {acc.brokerOrFirmName ? ` · ${acc.brokerOrFirmName}` : ''} ·{' '}
                    <strong className="mono-num">
                      {maskCurrency(acc.currentBalance, currency, privacyMode)}
                    </strong>
                  </p>
                </div>
              </div>

              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
                <X size={15} />
              </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}

            {/* Clean 2-Tab Toggle */}
            <div className="bt-workspace-subtabs" role="tablist" style={{ marginBottom: '0.9rem' }}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'OVERVIEW'}
                className={`bt-subtab-btn${tab === 'OVERVIEW' ? ' active' : ''}`}
                onClick={() => setTab('OVERVIEW')}
              >
                Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'CASHFLOWS'}
                className={`bt-subtab-btn${tab === 'CASHFLOWS' ? ' active' : ''}`}
                onClick={() => setTab('CASHFLOWS')}
              >
                Deposits &amp; Withdrawals ({(cockpit?.cashflows || []).length})
              </button>
            </div>

            {tab === 'OVERVIEW' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {/* Clean 2x2 Essential Tiles */}
                <div className="prop-cockpit-gauges">
                  <div className="prop-intel-box">
                    <span className="bt-kpi-label">TRADING PROFIT</span>
                    <div className="prop-metric-head" style={{ marginTop: '0.28rem' }}>
                      <strong
                        className={`mono-num ${
                          pnlNum > 0 ? 'text-profit' : pnlNum < 0 ? 'text-loss' : ''
                        }`}
                        style={{ fontSize: '1.08rem' }}
                      >
                        {maskCurrency(acc.netProfitLoss, currency, privacyMode, {
                          signed: pnlNum !== 0,
                        })}
                      </strong>
                      <span className="muted mono-num" style={{ fontSize: '0.78rem' }}>
                        {ret.timeWeightedReturnPercent > 0 ? '+' : ''}
                        {ret.timeWeightedReturnPercent}% return
                      </span>
                    </div>
                    <span className="muted" style={{ fontSize: '0.75rem', display: 'block', marginTop: '0.22rem' }}>
                      {ret.totalClosedTrades ?? 0} trades · {ret.winRate ?? 0}% win rate
                    </span>
                  </div>

                  <div className="prop-intel-box">
                    <span className="bt-kpi-label">MONEY PUT IN</span>
                    <div className="prop-metric-head" style={{ marginTop: '0.28rem' }}>
                      <strong className="mono-num" style={{ fontSize: '1.08rem' }}>
                        {maskCurrency(cfSum.netCapitalInvested ?? 0, currency, privacyMode)}
                      </strong>
                      <span className="muted mono-num" style={{ fontSize: '0.78rem' }}>
                        {cfSum.isHouseMoney ? (
                          <span className="inline-flex-icon">
                            <Trophy size={13} aria-hidden="true" />
                            <span>Trading Risk-Free</span>
                          </span>
                        ) : (
                          `${cfSum.principalRecoveryPercent ?? 0}% withdrawn back`
                        )}
                      </span>
                    </div>
                    <span className="muted" style={{ fontSize: '0.75rem', display: 'block', marginTop: '0.22rem' }}>
                      Deposited {maskCurrency(cfSum.totalDeposited ?? 0, currency, privacyMode)} · Withdrawn{' '}
                      {maskCurrency(cfSum.totalWithdrawn ?? 0, currency, privacyMode)}
                    </span>
                  </div>

                  <div className="prop-intel-box">
                    <span className="bt-kpi-label">PEAK &amp; RISK LIMITS</span>
                    <div className="prop-metric-head" style={{ marginTop: '0.28rem' }}>
                      <strong
                        className={`mono-num ${ddPct > 0 ? 'text-loss' : 'text-profit'}`}
                        style={{ fontSize: '1.02rem' }}
                      >
                        {ddPct > 0 ? `-${ddPct}% below high` : 'At All-Time High'}
                      </strong>
                      <span className="muted mono-num" style={{ fontSize: '0.78rem' }}>
                        {gr.dailyLoss?.status !== 'UNCONFIGURED' && gr.dailyLoss?.limitAmount
                          ? `Daily ${maskCurrency(gr.dailyLoss.usedAmount, currency, privacyMode)}/${maskCurrency(
                              gr.dailyLoss.limitAmount,
                              currency,
                              privacyMode
                            )}`
                          : 'No daily limit'}
                      </span>
                    </div>
                    <span className="muted" style={{ fontSize: '0.75rem', display: 'block', marginTop: '0.22rem' }}>
                      Highest balance: {maskCurrency(dh.highWaterMark, currency, privacyMode)}
                    </span>
                  </div>

                  <div className="prop-intel-box">
                    <div className="prop-metric-head">
                      <span className="bt-kpi-label">GROWTH TARGET</span>
                      <button
                        type="button"
                        className="an-mini-toggle"
                        style={{ padding: '0.12rem 0.5rem', fontSize: '0.7rem' }}
                        onClick={() => setEditingGoal((prev) => !prev)}
                      >
                        {editingGoal ? 'Done' : gp ? 'Edit' : 'Set'}
                      </button>
                    </div>
                    {!editingGoal ? (
                      <>
                        <div className="prop-metric-head" style={{ marginTop: '0.28rem' }}>
                          <strong className="mono-num" style={{ fontSize: '1.02rem' }}>
                            {gp ? maskCurrency(gp.targetBalance, currency, privacyMode) : 'Not set'}
                          </strong>
                          {gp && (
                            <span className="muted mono-num" style={{ fontSize: '0.78rem' }}>
                              {gp.progressPercent}%
                            </span>
                          )}
                        </div>
                        {gp && (
                          <div className="progress-track" style={{ marginTop: '0.4rem' }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${clampPct(gp.progressPercent)}%`,
                                background:
                                  gp.estimateStatus === 'GOAL_REACHED'
                                    ? 'var(--gold)'
                                    : 'var(--success)',
                              }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <form onSubmit={handleSaveGoal} style={{ marginTop: '0.35rem' }}>
                        <div className="actions-row" style={{ gap: '0.35rem' }}>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            className="input"
                            style={{ padding: '0.32rem 0.5rem', fontSize: '0.82rem' }}
                            placeholder="Target $"
                            value={goalInput}
                            onChange={(e) => setGoalInput(e.target.value)}
                          />
                          <button type="submit" className="btn btn-primary btn-sm" disabled={savingGoal}>
                            Save
                          </button>
                          {gp && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleClearGoal}
                              disabled={savingGoal}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {goalError && (
                          <span className="text-loss" style={{ fontSize: '0.72rem' }}>
                            {goalError}
                          </span>
                        )}
                      </form>
                    )}
                  </div>
                </div>

                {/* Single Equity Curve (only if trades/cashflows exist) */}
                {(cockpit?.equityVsDepositsSeries || []).length > 1 && (
                  <div className="prop-intel-box" style={{ paddingBottom: '0.4rem' }}>
                    <EquityVsDepositsChart
                      series={cockpit.equityVsDepositsSeries}
                      currency={currency}
                      privacyMode={privacyMode}
                      height={175}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <form className="live-growth-form" onSubmit={handleAddCashflow}>
                  {flowError && (
                    <div className="alert alert-error" style={{ marginBottom: '0.5rem' }}>
                      {flowError}
                    </div>
                  )}
                  <div className="form-row">
                    <label>
                      <span>Type</span>
                      <select
                        className="select"
                        value={flowType}
                        onChange={(e) => setFlowType(e.target.value)}
                      >
                        <option value="DEPOSIT">Deposit (+)</option>
                        <option value="WITHDRAWAL">Withdrawal (-)</option>
                        <option value="ADJUSTMENT">Adjustment (+/-)</option>
                      </select>
                    </label>
                    <label>
                      <span>Amount ({currency})</span>
                      <input
                        type="number"
                        step="0.01"
                        className="input"
                        placeholder="500.00"
                        value={flowAmount}
                        onChange={(e) => setFlowAmount(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      <span>Date</span>
                      <input
                        type="date"
                        className="input"
                        value={flowDate}
                        onChange={(e) => setFlowDate(e.target.value)}
                        required
                      />
                    </label>
                  </div>
                  <div className="form-row" style={{ marginTop: '0.45rem' }}>
                    <label>
                      <span>Method</span>
                      <select
                        className="select"
                        value={flowMethod}
                        onChange={(e) => setFlowMethod(e.target.value)}
                      >
                        {CASHFLOW_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Notes</span>
                      <input
                        type="text"
                        className="input"
                        placeholder="Optional"
                        value={flowNotes}
                        onChange={(e) => setFlowNotes(e.target.value)}
                      />
                    </label>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={savingFlow}>
                        {savingFlow ? 'Saving...' : '+ Add'}
                      </button>
                    </div>
                  </div>
                </form>

                {(cockpit?.cashflows || []).length === 0 ? (
                  <p className="muted" style={{ textAlign: 'center', margin: '0.75rem 0' }}>
                    No cashflows recorded yet.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Amount</th>
                          <th>Method</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {cockpit.cashflows.map((cf) => (
                          <tr key={cf.id}>
                            <td className="mono-num">{cf.flowDate}</td>
                            <td>
                              <span
                                className={`badge ${
                                  cf.flowType === 'DEPOSIT'
                                    ? 'badge-info'
                                    : cf.flowType === 'WITHDRAWAL'
                                      ? 'badge-profit'
                                      : 'badge-muted'
                                }`}
                              >
                                {cf.flowType}
                              </span>
                            </td>
                            <td className="mono-num">
                              {cf.flowType === 'WITHDRAWAL' ? '-' : cf.amount > 0 ? '+' : ''}
                              {maskCurrency(Math.abs(cf.amount), currency, privacyMode)}
                            </td>
                            <td>{cf.method || '—'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleDeleteCashflow(cf.id)}
                                title="Delete"
                                aria-label="Delete cashflow"
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Minimal Footer */}
            <div className="prop-cockpit-footer" style={{ justifyContent: 'space-between' }}>
              <div className="actions-row" style={{ gap: '0.4rem', flexWrap: 'wrap' }}>
                <Link
                  to={`/achievements?accountId=${acc.accountId}`}
                  className="btn btn-secondary btn-sm"
                  onClick={onClose}
                >
                  <span className="inline-flex-icon">
                    <Trophy size={14} aria-hidden="true" />
                    <span>Achievements &amp; Certs</span>
                  </span>
                </Link>
                {onEditAccount && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onEditAccount(acc);
                    }}
                  >
                    Edit
                  </button>
                )}
                {onEditRiskLimits && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onEditRiskLimits(acc);
                    }}
                  >
                    Risk Limits
                  </button>
                )}
                {onToggleScope && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onToggleScope(acc.accountId)}
                  >
                    {isScoped ? (
                      <span className="inline-flex-icon">
                        <span>Scoped</span>
                        <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                      </span>
                    ) : (
                      'Scope'
                    )}
                  </button>
                )}
                {onArchiveAccount && acc.status !== 'ARCHIVED' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      onArchiveAccount(acc);
                    }}
                  >
                    Archive
                  </button>
                )}
                {onDeleteAccount && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      onClose();
                      onDeleteAccount(acc);
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setTab('CASHFLOWS')}
              >
                + Cashflow
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
