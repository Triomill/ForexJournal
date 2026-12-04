import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Banknote,
  Check,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { formatMoney } from './analytics/chartUtils.js';
import { formatCurrencyAmount } from '../utils/formatters.js';

const PAYOUT_METHODS = ['Rise / Bank', 'Wise', 'Crypto USDT', 'Bank Wire', 'Plane'];

function clampPct(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

export function LogPayoutModal({ account, onClose, onSave }) {
  const [grossAmount, setGrossAmount] = useState('');
  const [profitSplitPercent, setProfitSplitPercent] = useState(
    account?.rules?.profitSplitPercent ?? '80.00'
  );
  const [feeRefundAmount, setFeeRefundAmount] = useState('0');
  const [payoutDate, setPayoutDate] = useState(new Date().toISOString().slice(0, 10));
  const [payoutMethod, setPayoutMethod] = useState('Rise / Bank');
  const [status, setStatus] = useState('RECEIVED');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const currency = account?.currency || 'USD';

  const netPreview = useMemo(() => {
    const gross = Number(grossAmount);
    const split = Number(profitSplitPercent);
    const refund = Number(feeRefundAmount || 0);
    if (!Number.isFinite(gross) || gross <= 0) return { netShare: 0, totalCash: 0 };
    const netShare = (gross * (Number.isFinite(split) ? split : 80)) / 100;
    return {
      netShare,
      totalCash: netShare + (Number.isFinite(refund) && refund > 0 ? refund : 0),
    };
  }, [grossAmount, profitSplitPercent, feeRefundAmount]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const gross = Number(grossAmount);
    if (!Number.isFinite(gross) || gross <= 0) {
      setError('Enter a valid positive gross withdrawal amount.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(account.accountId, {
        grossAmount: gross.toFixed(2),
        profitSplitPercent,
        feeRefundAmount: feeRefundAmount || '0',
        payoutDate,
        payoutMethod,
        status,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to log payout.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Log Prop Payout"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>Log Funded Payout</h2>
            <p className="muted" style={{ fontSize: '0.8rem', margin: '0.2rem 0 0' }}>
              {account.accountName} · {account.propFirmName}
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-row">
            <label>
              <span>Gross Withdrawn ({currency})</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                className="input"
                placeholder="2500.00"
                value={grossAmount}
                onChange={(e) => setGrossAmount(e.target.value)}
                required
              />
            </label>

            <label>
              <span>Profit Split (%)</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                className="input"
                value={profitSplitPercent}
                onChange={(e) => setProfitSplitPercent(e.target.value)}
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              <span>Challenge Fee Refund ({currency})</span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                placeholder="0.00"
                value={feeRefundAmount}
                onChange={(e) => setFeeRefundAmount(e.target.value)}
              />
            </label>

            <label>
              <span>Payout Method</span>
              <select
                className="select"
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
              >
                {PAYOUT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-row">
            <label>
              <span>Payout Date</span>
              <input
                type="date"
                className="input"
                value={payoutDate}
                onChange={(e) => setPayoutDate(e.target.value)}
              />
            </label>

            <label>
              <span>Status</span>
              <select
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="RECEIVED">Received (Cash In Bank)</option>
                <option value="APPROVED">Approved</option>
                <option value="REQUESTED">Requested</option>
              </select>
            </label>
          </div>

          <div className="prop-net-preview">
            <div>
              <span className="muted" style={{ fontSize: '0.78rem', display: 'block' }}>
                Trader Net Cash Received ({profitSplitPercent}% split + refund)
              </span>
              <strong className="mono-num text-profit" style={{ fontSize: '1.05rem' }}>
                +{formatCurrencyAmount(netPreview.totalCash, currency)}
              </strong>
            </div>
            <span className="badge badge-profit">Auto-logs Achievement</span>
          </div>

          <label>
            <span>Notes (optional)</span>
            <input
              type="text"
              className="input"
              placeholder="e.g. First bi-weekly payout + fee refund"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                'Recording...'
              ) : (
                <span className="inline-flex-icon">
                  <Banknote size={14} aria-hidden="true" />
                  <span>Record Payout</span>
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PropAccountCockpitModal({
  account,
  onClose,
  onOpenLogPayout,
  onMarkBreached,
  onResetChallenge,
}) {
  const [subMode, setSubMode] = useState(null); // null | 'BREACH' | 'RESET'
  const [resetFee, setResetFee] = useState('');
  const [breachReason, setBreachReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!account) return null;

  const r = account.rules || {};
  const p = account.progress || {};
  const currency = account.currency || 'USD';
  const isFunded = account.currentPhase === 'FUNDED' || account.accountType === 'PROP_FUNDED';
  const isFailed = account.accountStatus === 'FAILED';
  const isTwoStep =
    Number(r.phase2TargetAmount ?? 0) > 0 ||
    account.currentPhase === 'PHASE_2' ||
    (account.phaseHistory || []).some((h) => h.phase === 'PHASE_2');
  const isInstant =
    isFunded &&
    (r.challengeType === 'INSTANT' || account.challengeType === 'INSTANT') &&
    !(account.phaseHistory || []).some((h) => h.phase === 'PHASE_1' || h.phase === 'PHASE_2');

  const steps = isInstant
    ? [{ key: 'FUNDED', label: 'Instant Funded', Icon: Zap }]
    : isTwoStep
      ? [
          { key: 'PHASE_1', label: 'Phase 1' },
          { key: 'PHASE_2', label: 'Phase 2' },
          { key: 'FUNDED', label: 'Funded', Icon: Trophy },
        ]
      : [
          { key: 'PHASE_1', label: '1-Step Eval' },
          { key: 'FUNDED', label: 'Funded', Icon: Trophy },
        ];

  function getStepStatus(stepKey) {
    const passed = (account.phaseHistory || []).some(
      (h) =>
        h.phase === stepKey &&
        (h.resetCycle ?? 1) === (account.resetCycle ?? 1) &&
        h.status === 'PASSED'
    );
    if (passed) return 'completed';
    if (account.currentPhase === 'PHASE_2' && stepKey === 'PHASE_1') return 'completed';
    if (isFunded && stepKey !== 'FUNDED') return 'completed';
    if (isFailed && stepKey === account.currentPhase) return 'failed';
    if (stepKey === account.currentPhase) return isFunded ? 'active-funded' : 'active';
    return 'upcoming';
  }

  const riskBadgeMap = {
    SAFE: { label: 'SAFE', cls: 'badge-profit', Icon: ShieldCheck },
    CAUTION: { label: 'CAUTION', cls: 'badge-warning', Icon: AlertTriangle },
    DANGER: { label: 'DANGER', cls: 'badge-loss', Icon: AlertOctagon },
    FUNDED: { label: 'FUNDED', cls: 'badge-gold', Icon: Trophy },
    FAILED: { label: 'FAILED', cls: 'badge-danger', Icon: ShieldAlert },
  };
  const riskMeta = riskBadgeMap[account.riskSignal] || riskBadgeMap.SAFE;

  const dailyLimit = Number(r.dailyDrawdownLimitAmount ?? 0);
  const maxDdLimit = Number(r.maxOverallDrawdownAmount ?? 0);
  const cons = account.consistencyAnalysis || {};

  const willGraduateToFunded =
    account.currentPhase === 'PHASE_2' ||
    (account.currentPhase === 'PHASE_1' && !isTwoStep);
  const nextPhaseLabel = willGraduateToFunded ? 'Funded' : 'Phase 2';
  const targetAmount = Number(account.profitTargetAmount ?? 0);
  const currentNetPnl = Number(account.currentPhaseNetPnl ?? 0);
  const targetRemaining = targetAmount > 0 ? Math.max(0, targetAmount - currentNetPnl) : 0;
  const minDays = Number(account.minTradingDays ?? 0);
  const daysCompleted = Number(account.tradingDaysCompleted ?? 0);
  const daysRemaining = minDays > 0 ? Math.max(0, minDays - daysCompleted) : 0;
  const consistencyPending = Number(cons.rulePercent ?? 0) > 0 && cons.isPassing === false;
  const consistencyNeedAmt = Number(cons.additionalProfitNeededToDilute ?? 0);

  let autoGraduateText = `Promotes to ${nextPhaseLabel} automatically when targets are met`;
  if (targetRemaining > 0 && daysRemaining > 0) {
    autoGraduateText = `Auto-promotes to ${nextPhaseLabel} when ${formatCurrencyAmount(targetRemaining, currency)} target & ${daysRemaining} trading ${daysRemaining === 1 ? 'day is' : 'days are'} met`;
  } else if (targetRemaining > 0) {
    autoGraduateText = `Auto-promotes to ${nextPhaseLabel} when ${formatCurrencyAmount(targetRemaining, currency)} target is met`;
  } else if (daysRemaining > 0) {
    autoGraduateText = `Auto-promotes to ${nextPhaseLabel} when ${daysRemaining} trading ${daysRemaining === 1 ? 'day is' : 'days are'} met`;
  } else if (consistencyPending) {
    autoGraduateText = `Auto-promotes to ${nextPhaseLabel} once ${cons.rulePercent}% consistency rule (+${formatCurrencyAmount(consistencyNeedAmt, currency)}) is met`;
  }
  if ((targetRemaining > 0 || daysRemaining > 0) && consistencyPending && consistencyNeedAmt > 0) {
    autoGraduateText += ` · Consistency: +${formatCurrencyAmount(consistencyNeedAmt, currency)}`;
  }

  async function handleConfirmBreach(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onMarkBreached(account.accountId, {
        failureReason: breachReason.trim() || 'Intraday floating daily drawdown breach',
      });
      setSubMode(null);
    } catch (err) {
      setError(err.message || 'Could not mark account as failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onResetChallenge(account.accountId, {
        resetFeeAmount: resetFee || undefined,
      });
      setSubMode(null);
    } catch (err) {
      setError(err.message || 'Reset failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${account.accountName} Compliance Cockpit`}
      onClick={onClose}
    >
      <aside
        className="drawer-panel wide"
        style={{ padding: 20, overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="prop-cockpit-header">
          <div className="account-card-identity">
            <BrandLogo name={account.propFirmName} size={42} />
            <div>
              <div className="actions-row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.18rem' }}>{account.accountName}</h2>
                <span className="badge badge-info">
                  {(account.drawdownType || 'STATIC').replace(/_/g, ' ')}
                </span>
                <span className={`badge ${riskMeta.cls}`}>
                  <span className="inline-flex-icon">
                    <riskMeta.Icon size={12} aria-hidden="true" />
                    <span>{riskMeta.label}</span>
                  </span>
                </span>
              </div>
              <p className="muted" style={{ margin: '0.18rem 0 0', fontSize: '0.82rem' }}>
                {account.propFirmName}
                {account.planName ? ` · ${account.planName}` : ''} · Attempt #{account.resetCycle ?? 1} ·{' '}
                Balance: <strong className="mono-num">{formatCurrencyAmount(account.currentBalance, currency)}</strong>
              </p>
            </div>
          </div>

          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '0.85rem' }}>
            {error}
          </div>
        )}

        {/* Visual Lifecycle Stepper */}
        <div className="prop-stepper-row" style={{ marginBottom: '0.9rem' }}>
          <div className="prop-stepper" role="list">
            {steps.map((st, idx) => {
              const stStatus = getStepStatus(st.key);
              const passedEntry = (account.phaseHistory || []).find(
                (h) =>
                  h.phase === st.key &&
                  (h.resetCycle ?? 1) === (account.resetCycle ?? 1) &&
                  h.status === 'PASSED'
              );
              return (
                <div key={st.key} className="prop-step-item" role="listitem">
                  <div className={`prop-step-pill ${stStatus}`}>
                    <span className={`prop-step-indicator ${stStatus}`} aria-hidden="true">
                      {stStatus === 'completed' ? (
                        <Check size={11} strokeWidth={2.5} />
                      ) : stStatus === 'failed' ? (
                        <X size={11} strokeWidth={2.5} />
                      ) : stStatus === 'active' || stStatus === 'active-funded' ? (
                        <span className="prop-step-dot" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span className="prop-step-label">
                      {st.Icon ? (
                        <span className="inline-flex-icon">
                          <st.Icon size={12} aria-hidden="true" />
                          <span>
                            {st.label}
                            {passedEntry ? ` (${passedEntry.tradingDays || 0}d)` : ''}
                          </span>
                        </span>
                      ) : (
                        <>
                          {st.label}
                          {passedEntry ? ` (${passedEntry.tradingDays || 0}d)` : ''}
                        </>
                      )}
                    </span>
                  </div>
                  {idx < steps.length - 1 && (
                    <span className={`prop-step-arrow ${stStatus === 'completed' ? 'completed' : ''}`}>
                      ›
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Red Breach Autopsy Banner */}
        {isFailed && (
          <div className="prop-breach-banner" style={{ marginBottom: '0.95rem' }} role="alert">
            <div className="prop-breach-content">
              <strong>
                <span className="inline-flex-icon">
                  <ShieldAlert size={15} aria-hidden="true" />
                  <span>Breach Autopsy — Account Failed</span>
                </span>
              </strong>
              <span>{account.failureReason || 'Drawdown rule breached on this evaluation cycle.'}</span>
            </div>
          </div>
        )}

        {/* Real-Time Risk Referee Panel (4 Crisp Gauges) */}
        <div className="prop-cockpit-gauges">
          {/* 1. Daily Drawdown Headroom */}
          <div className="prop-intel-box">
            <div className="prop-metric-head">
              <span className="bt-kpi-label">1. DAILY DRAWDOWN HEADROOM</span>
              <strong className="mono-num">
                {dailyLimit > 0
                  ? `${formatCurrencyAmount(account.dailyDdRoomLeft, currency)} left`
                  : 'No Limit'}
              </strong>
            </div>
            <div className="prop-metric-head" style={{ marginTop: '0.35rem', fontSize: '0.78rem' }}>
              <span className="muted">Used Today: {formatCurrencyAmount(account.dailyLossToday, currency)}</span>
              <span className="muted">
                Limit: {dailyLimit > 0 ? formatCurrencyAmount(dailyLimit, currency) : '—'}
              </span>
            </div>
            {dailyLimit > 0 && (
              <div className="progress-track" style={{ marginTop: '0.45rem' }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${clampPct(account.dailyDdUsedPercent)}%`,
                    background:
                      account.dailyDdUsedPercent >= 85
                        ? 'var(--danger)'
                        : account.dailyDdUsedPercent >= 60
                          ? 'var(--warning)'
                          : 'var(--success)',
                  }}
                />
              </div>
            )}
          </div>

          {/* 2. Max Overall Drawdown Floor */}
          <div className="prop-intel-box">
            <div className="prop-metric-head">
              <span className="bt-kpi-label">2. MAX OVERALL DD FLOOR</span>
              <strong className="mono-num text-profit">
                {maxDdLimit > 0
                  ? `${formatCurrencyAmount(account.maxDdRoomLeft, currency)} cushion`
                  : 'No Limit'}
              </strong>
            </div>
            <div className="prop-metric-head" style={{ marginTop: '0.35rem', fontSize: '0.78rem' }}>
              <span className="muted">
                Floor:{' '}
                <strong className="text-loss">
                  {account.maxDdFloorBalance !== null
                    ? formatCurrencyAmount(account.maxDdFloorBalance, currency)
                    : '—'}
                </strong>
              </span>
              <span className="muted">HWM: {formatCurrencyAmount(p.highWaterMarkBalance, currency)}</span>
            </div>
            {maxDdLimit > 0 && (
              <div className="progress-track" style={{ marginTop: '0.45rem' }}>
                <div
                  className="progress-fill"
                  style={{
                    width: `${clampPct(account.maxDdUsedPercent)}%`,
                    background:
                      account.maxDdUsedPercent >= 85
                        ? 'var(--danger)'
                        : account.maxDdUsedPercent >= 60
                          ? 'var(--warning)'
                          : 'var(--accent)',
                  }}
                />
              </div>
            )}
          </div>

          {/* 3. Profit Target / Payout Eligibility */}
          <div className="prop-intel-box">
            {isFunded ? (
              <>
                <div className="prop-metric-head">
                  <span className="bt-kpi-label">3. PAYOUT ELIGIBILITY</span>
                  <span className="badge badge-gold">{Number(r.profitSplitPercent ?? 80)}% Split</span>
                </div>
                <div className="prop-metric-head" style={{ marginTop: '0.4rem', fontSize: '0.82rem' }}>
                  <span className="muted">Active Trading P&amp;L</span>
                  <strong
                    className={`mono-num ${
                      account.currentPhaseNetPnl >= 0 ? 'text-profit' : 'text-loss'
                    }`}
                  >
                    {formatMoney(account.currentPhaseNetPnl, currency, {
                      signed: account.currentPhaseNetPnl !== 0,
                    })}
                  </strong>
                </div>
                <div className="prop-metric-head" style={{ marginTop: '0.25rem', fontSize: '0.78rem' }}>
                  <span className="muted">Trading Days Logged</span>
                  <strong className="mono-num">{account.tradingDaysCompleted} day(s)</strong>
                </div>
              </>
            ) : (
              <>
                <div className="prop-metric-head">
                  <span className="bt-kpi-label">3. TARGET &amp; MIN DAYS</span>
                  <strong className="mono-num">
                    {account.profitTargetPercent !== null ? `${account.profitTargetPercent}%` : '—'}
                  </strong>
                </div>
                <div className="prop-metric-head" style={{ marginTop: '0.35rem', fontSize: '0.78rem' }}>
                  <span className="muted">
                    {formatCurrencyAmount(account.currentPhaseNetPnl, currency)} /{' '}
                    {account.profitTargetAmount
                      ? formatCurrencyAmount(account.profitTargetAmount, currency)
                      : 'No Target'}
                  </span>
                  <span className="muted">
                    {account.tradingDaysCompleted}
                    {account.minTradingDays ? ` / ${account.minTradingDays}d` : 'd'}
                  </span>
                </div>
                {account.profitTargetAmount > 0 && (
                  <div className="progress-track" style={{ marginTop: '0.45rem' }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${clampPct(account.profitTargetPercent)}%`,
                        background: 'var(--success)',
                      }}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {/* 4. Live Consistency Rule Radar */}
          <div className={`prop-intel-box ${cons.rulePercent > 0 ? (cons.isPassing ? 'ok' : 'warn') : ''}`}>
            <div className="prop-metric-head">
              <span className="bt-kpi-label">4. CONSISTENCY RULE RADAR</span>
              {cons.rulePercent > 0 ? (
                <span className={`badge ${cons.isPassing ? 'badge-profit' : 'badge-warning'}`}>
                  {cons.isPassing ? (
                    <span className="inline-flex-icon">
                      <span>SAFE</span>
                      <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  ) : (
                    `${cons.bestDaySharePercent}% / ${cons.rulePercent}%`
                  )}
                </span>
              ) : (
                <span className="badge badge-muted">No Cap</span>
              )}
            </div>
            {cons.rulePercent > 0 ? (
              <>
                <div className="prop-metric-head" style={{ marginTop: '0.35rem', fontSize: '0.78rem' }}>
                  <span className="muted">Best Day: {formatCurrencyAmount(cons.bestDayProfit, currency)}</span>
                  <span className="muted">Share: {cons.bestDaySharePercent}%</span>
                </div>
                {!cons.isPassing && cons.additionalProfitNeededToDilute > 0 ? (
                  <p className="prop-dilution-tip" style={{ marginTop: '0.45rem' }}>
                    Need{' '}
                    <strong>
                      +{formatCurrencyAmount(cons.additionalProfitNeededToDilute, currency)}
                    </strong>{' '}
                    more profit to satisfy {cons.rulePercent}% consistency rule.
                  </p>
                ) : (
                  <p className="prop-dilution-tip ok" style={{ marginTop: '0.45rem' }}>
                    Within {cons.rulePercent}% best-day cap.
                  </p>
                )}
              </>
            ) : (
              <p className="muted" style={{ fontSize: '0.78rem', margin: '0.4rem 0 0' }}>
                No consistency % cap enforced on this plan.
              </p>
            )}
          </div>
        </div>

        {/* Account Business ROI Strip */}
        <div className="prop-roi-strip">
          <div>
            <span className="muted">Fees Paid</span>
            <strong className="mono-num text-loss">
              -{formatCurrencyAmount(account.totalFeesOnAccount, currency)}
            </strong>
          </div>
          <div>
            <span className="muted">Payouts Received</span>
            <strong className="mono-num text-profit">
              +{formatCurrencyAmount(account.totalPayoutsOnAccount, currency)}
            </strong>
          </div>
          <div>
            <span className="muted">Account Net Cash ROI</span>
            <strong
              className={`mono-num ${account.accountNetCashRoi >= 0 ? 'text-profit' : 'text-loss'}`}
            >
              {formatMoney(account.accountNetCashRoi, currency, {
                signed: account.accountNetCashRoi !== 0,
              })}
            </strong>
          </div>
        </div>

        {/* Inline Sub-Action Prompt (Report Breach / Reset) */}
        {subMode === 'BREACH' && (
          <form onSubmit={handleConfirmBreach} className="prop-subaction-box warn">
            <strong>
              <span className="inline-flex-icon">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>Report Account Breach / Failure</span>
              </span>
            </strong>
            <input
              type="text"
              className="input"
              style={{ marginTop: '0.45rem' }}
              placeholder="e.g. Intraday floating daily drawdown breach"
              value={breachReason}
              onChange={(e) => setBreachReason(e.target.value)}
            />
            <div className="actions-row" style={{ marginTop: '0.65rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubMode(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-sm" disabled={busy}>
                {busy ? 'Saving...' : 'Confirm Breach'}
              </button>
            </div>
          </form>
        )}

        {subMode === 'RESET' && (
          <form onSubmit={handleConfirmReset} className="prop-subaction-box">
            <strong>
              <span className="inline-flex-icon">
                <RefreshCw size={14} aria-hidden="true" />
                <span>Reset Challenge (Start Attempt #{(account.resetCycle ?? 1) + 1})</span>
              </span>
            </strong>
            <label style={{ marginTop: '0.45rem', display: 'block' }}>
              <span className="muted" style={{ fontSize: '0.78rem' }}>
                Reset / Re-purchase Fee ({currency}, optional — logs RESET_FEE expense)
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                className="input"
                placeholder="e.g. 99.00"
                value={resetFee}
                onChange={(e) => setResetFee(e.target.value)}
              />
            </label>
            <div className="actions-row" style={{ marginTop: '0.65rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSubMode(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          </form>
        )}

        {/* Real-World Lifecycle Action Footer */}
        <div className="prop-cockpit-footer">
          <Link
            to={`/achievements?accountId=${account.accountId}`}
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            <span className="inline-flex-icon">
              <Trophy size={14} aria-hidden="true" />
              <span>Achievements &amp; Certs</span>
            </span>
          </Link>
          {isFailed ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSubMode('RESET')}
            >
              <span className="inline-flex-icon">
                <RefreshCw size={14} aria-hidden="true" />
                <span>Reset Challenge</span>
              </span>
            </button>
          ) : isFunded ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onOpenLogPayout(account)}
              >
                <span className="inline-flex-icon">
                  <Banknote size={14} aria-hidden="true" />
                  <span>Log Payout</span>
                </span>
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setSubMode('BREACH')}
              >
                Report Breach
              </button>
            </>
          ) : (
            <>
              <div className="prop-auto-graduate-badge" role="status">
                <span className="inline-flex-icon">
                  <Lock size={13} aria-hidden="true" />
                  <span>{autoGraduateText}</span>
                </span>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setSubMode('BREACH')}
              >
                Report Intraday Breach
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
