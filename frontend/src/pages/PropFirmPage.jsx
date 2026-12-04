import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Banknote,
  Check,
  ShieldAlert,
  ShieldCheck,
  Target,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import AccountFormModal from '../components/AccountFormModal.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import PropAccountCockpitModal, {
  LogPayoutModal,
} from '../components/PropAccountCockpitModal.jsx';
import {
  FirmCashflowRoiChart,
  LifecycleConversionFunnel,
  PropCapitalAllocationDonut,
} from '../components/prop/PropCommandCharts.jsx';
import { formatMoney } from '../components/analytics/chartUtils.js';
import { formatCurrencyAmount } from '../utils/formatters.js';

const STAGE_TABS = [
  { id: 'ALL', label: 'All Prop Accounts', Icon: null },
  { id: 'EVAL', label: 'Evaluations', Icon: Target },
  { id: 'FUNDED', label: 'Funded', Icon: Trophy },
  { id: 'FAILED', label: 'Failed', Icon: ShieldAlert },
  { id: 'PAYOUTS', label: 'Payout Ledger', Icon: Banknote },
];

const RISK_PILLS = {
  SAFE: { label: 'SAFE', cls: 'badge-profit', Icon: ShieldCheck },
  CAUTION: { label: 'CAUTION', cls: 'badge-warning', Icon: AlertTriangle },
  DANGER: { label: 'DANGER', cls: 'badge-loss', Icon: AlertOctagon },
  FUNDED: { label: 'FUNDED', cls: 'badge-gold', Icon: Trophy },
  FAILED: { label: 'FAILED', cls: 'badge-danger', Icon: ShieldAlert },
};

function clampPct(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
}

function MiniLifecycleLine({ acc }) {
  const isTwoStep =
    Number(acc.rules?.phase2TargetAmount ?? 0) > 0 ||
    acc.currentPhase === 'PHASE_2' ||
    (acc.phaseHistory || []).some((h) => h.phase === 'PHASE_2');
  const isFunded = acc.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED';
  const isInstant =
    isFunded &&
    (acc.challengeType === 'INSTANT' || acc.rules?.challengeType === 'INSTANT') &&
    !(acc.phaseHistory || []).some((h) => h.phase === 'PHASE_1' || h.phase === 'PHASE_2');
  const isFailed = acc.accountStatus === 'FAILED';

  const nodes = isInstant
    ? [{ key: 'FUNDED', label: 'Instant Funded', Icon: Zap }]
    : isTwoStep
      ? [
          { key: 'PHASE_1', label: 'P1' },
          { key: 'PHASE_2', label: 'P2' },
          { key: 'FUNDED', label: 'Funded' },
        ]
      : [
          { key: 'PHASE_1', label: 'P1' },
          { key: 'FUNDED', label: 'Funded' },
        ];

  function statusFor(key) {
    const passed = (acc.phaseHistory || []).some(
      (h) => h.phase === key && (h.resetCycle ?? 1) === (acc.resetCycle ?? 1) && h.status === 'PASSED'
    );
    if (passed) return 'done';
    if (acc.currentPhase === 'PHASE_2' && key === 'PHASE_1') return 'done';
    if (isFunded && key !== 'FUNDED') return 'done';
    if (isFailed && key === acc.currentPhase) return 'fail';
    if (key === acc.currentPhase) return 'active';
    return 'idle';
  }

  return (
    <div className="prop-mini-pipeline" aria-label="Lifecycle pipeline">
      {nodes.map((n, idx) => {
        const st = statusFor(n.key);
        return (
          <span key={n.key} className="prop-mini-node-wrap">
            <span className={`prop-mini-node ${st}`}>
              {st === 'done' ? (
                <Check size={10} strokeWidth={2.5} aria-hidden="true" />
              ) : st === 'fail' ? (
                <X size={10} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <span className={`prop-step-dot${st === 'idle' ? ' muted' : ''}`} aria-hidden="true" />
              )}
              {n.Icon ? (
                <span className="inline-flex-icon">
                  <n.Icon size={11} aria-hidden="true" />
                  <span>{n.label}</span>
                </span>
              ) : (
                <span>{n.label}</span>
              )}
            </span>
            {idx < nodes.length - 1 && <span className="prop-mini-sep">›</span>}
          </span>
        );
      })}
    </div>
  );
}

export default function PropFirmPage() {
  const { selectedAccountId, selectedAccount, createAccount, resetChallenge, refreshAccounts } =
    useAccounts();

  const [commandData, setCommandData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState('ALL');
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [cockpitAccountId, setCockpitAccountId] = useState(null);
  const [payoutAccount, setPayoutAccount] = useState(null);

  const loadCommandCenter = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.propFirms.commandCenter();
      setCommandData(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load Prop Tracker data.');
    } finally {
      setLoading(false);
    }
  }, []);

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

  const accounts = commandData?.accounts || [];
  const businessSummary = commandData?.businessSummary || {};
  const passRateFunnel = commandData?.passRateFunnel || {};
  const firmComparison = commandData?.firmComparison || [];
  const payouts = commandData?.payouts || [];
  const primaryCurrency = commandData?.primaryCurrency || 'USD';
  const conflict = Boolean(commandData?.currencyConflict);

  const scopedAccounts = useMemo(() => {
    const isSelectedProp =
      selectedAccount &&
      (selectedAccount.accountType === 'PROP_CHALLENGE' ||
        selectedAccount.accountType === 'PROP_FUNDED');
    if (selectedAccountId !== AGGREGATED_ACCOUNT_MODE && isSelectedProp) {
      return accounts.filter((a) => a.accountId === selectedAccountId);
    }
    return accounts;
  }, [accounts, selectedAccountId, selectedAccount]);

  const filteredAccounts = useMemo(() => {
    return scopedAccounts.filter((acc) => {
      const isFunded = acc.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED';
      if (activeTab === 'EVAL') return !isFunded && acc.accountStatus === 'ACTIVE';
      if (activeTab === 'FUNDED') return isFunded && acc.accountStatus === 'ACTIVE';
      if (activeTab === 'FAILED') return acc.accountStatus === 'FAILED';
      return true;
    });
  }, [scopedAccounts, activeTab]);

  const fundedAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (a.currentPhase === 'FUNDED' || a.accountType === 'PROP_FUNDED') &&
          a.accountStatus !== 'FAILED'
      ),
    [accounts]
  );

  const cockpitAccount = useMemo(
    () => accounts.find((a) => a.accountId === cockpitAccountId) || null,
    [accounts, cockpitAccountId]
  );

  async function handleCreatePropAccount(payload) {
    await createAccount(payload);
    await loadCommandCenter();
  }

  async function handleLogPayout(accountId, body) {
    await api.propFirms.createPayout(accountId, body);
    await loadCommandCenter();
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
  }

  async function handleDeletePayout(payoutId) {
    setError(null);
    try {
      await api.propFirms.deletePayout(payoutId);
      await loadCommandCenter();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleMarkBreached(accountId, body) {
    await api.propFirms.markBreached(accountId, body);
    await Promise.all([loadCommandCenter(), refreshAccounts()]);
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
  }

  async function handleResetChallenge(accountId, body) {
    await resetChallenge(accountId, body);
    await loadCommandCenter();
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
  }

  const netRoiDollar = Number(businessSummary.netCashRoiDollar ?? 0);
  const netRoiPct = Number(businessSummary.netCashRoiPercent ?? 0);

  return (
    <div className="dash-cockpit">
      {/* Prop Business & Governance Masthead */}
      <header className="fx-module-banner is-prop fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-prop)' }}>
            Prop Firm Referee &amp; Payout Ledger
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Evaluations, Funded Books &amp; Net Cash ROI
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Real-time drawdown floors (Static, EOD &amp; Intraday Trailing), consistency dilution
            math, phase promotion, and payout ROI across every firm.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'right' }}>
            <span className="label-kicker">Business Net Cash ROI</span>
            <div
              className={`mono-num ${netRoiDollar >= 0 ? 'tone-pos' : 'tone-neg'}`}
              style={{ fontSize: '1.45rem', fontWeight: 700, lineHeight: 1.1 }}
            >
              {formatMoney(netRoiDollar, primaryCurrency, { signed: netRoiDollar !== 0 })}
            </div>
            <span className="muted mono-num" style={{ fontSize: '0.73rem' }}>
              {netRoiPct > 0 ? `+${netRoiPct}%` : `${netRoiPct}%`} return on fees
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {fundedAccounts.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPayoutAccount(fundedAccounts[0])}
              >
                + Log Payout
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setPresetModalOpen(true)}
            >
              + Add Prop Account
            </button>
          </div>
        </div>
      </header>

      {/* 1. Stage Filter Toolbar */}
      <section className="ledger-filter-bar" aria-label="Prop desk controls">
        <div className="ledger-filter-group">
          <div className="seg-control" role="tablist" aria-label="Prop account stage filter">
            {STAGE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`seg-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.Icon ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <tab.Icon size={12} aria-hidden="true" />
                    <span>{tab.label}</span>
                  </span>
                ) : (
                  tab.label
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="ledger-filter-group">
          <span className="tag mono-num">
            {businessSummary.activeFundedCount ?? 0} Funded · {businessSummary.activeEvalCount ?? 0} Evals
          </span>
        </div>
      </section>

      {error && <div className="desk-alert error">{error}</div>}

      {conflict && (
        <div className="desk-alert warning">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            Your prop accounts use multiple currencies. Portfolio monetary aggregates reflect
            un-converted totals — inspect individual rows for exact currency figures.
          </span>
        </div>
      )}

      {loading && !commandData ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Loading Prop Firm Command Center…</div>
        </div>
      ) : (
        <>
          {/* 2. Asymmetric Prop Business Treasury Ribbon */}
          <section className="prop-treasury-ribbon" aria-label="Prop business metrics">
            <div className="prop-treasury-card is-primary">
              <span className="metric-label">Funded &amp; Eval Capital</span>
              <strong className="metric-value fx-editorial" style={{ fontSize: '1.65rem' }}>
                {formatMoney(businessSummary.totalFundedCapital ?? 0, primaryCurrency)}
              </strong>
              <span className="metric-sub mono-num">
                {businessSummary.activeFundedCount ?? 0} Funded · {businessSummary.activeEvalCount ?? 0} Evals (
                {formatMoney(businessSummary.totalEvalCapital ?? 0, primaryCurrency)})
              </span>
            </div>

            <div className="prop-treasury-card">
              <span className="metric-label">Total Payouts</span>
              <strong className="metric-value tone-pos">
                {formatMoney(businessSummary.totalPayoutsReceived ?? 0, primaryCurrency, {
                  signed: Number(businessSummary.totalPayoutsReceived ?? 0) > 0,
                })}
              </strong>
              <span className="metric-sub mono-num">
                {businessSummary.payoutsCount ?? 0} payouts received
              </span>
            </div>

            <div className="prop-treasury-card">
              <span className="metric-label">Fees &amp; Resets Spent</span>
              <strong className="metric-value">
                {formatMoney(businessSummary.totalFeesPaid ?? 0, primaryCurrency)}
              </strong>
              <span className="metric-sub mono-num">
                Across {businessSummary.totalAttempts ?? 0} attempt(s)
              </span>
            </div>

            <div className="prop-treasury-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className="metric-label">Net Cash ROI</span>
                <span className={`tag mono-num ${netRoiDollar >= 0 ? 'tag-profit' : 'tag-loss'}`}>
                  {netRoiPct > 0 ? `+${netRoiPct}%` : `${netRoiPct}%`}
                </span>
              </div>
              <strong
                className={`metric-value ${
                  netRoiDollar > 0 ? 'tone-pos' : netRoiDollar < 0 ? 'tone-neg' : ''
                }`}
              >
                {formatMoney(netRoiDollar, primaryCurrency, {
                  signed: netRoiDollar !== 0,
                })}
              </strong>
              <span className="metric-sub">Payouts + refunds minus fees</span>
            </div>
          </section>

          {/* 3. Intelligence Row (55% / 25% / 20%) */}
          <div className="prop-intel-55-25-20">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-title">Firm-by-Firm Cash Flow ROI</div>
                  <div className="panel-subtitle">Fees paid vs. payouts received</div>
                </div>
              </div>
              <div className="panel-pad">
                <FirmCashflowRoiChart
                  firmComparison={firmComparison}
                  currency={primaryCurrency}
                  height={235}
                />
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-title">Capital Allocation</div>
                  <div className="panel-subtitle">By lifecycle stage</div>
                </div>
              </div>
              <div className="panel-pad">
                <PropCapitalAllocationDonut
                  accounts={accounts}
                  currency={primaryCurrency}
                  height={185}
                />
              </div>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-title">Pass Funnel</div>
                  <div className="panel-subtitle">Conversion rates</div>
                </div>
              </div>
              <div className="panel-pad">
                <LifecycleConversionFunnel passRateFunnel={passRateFunnel} />
              </div>
            </section>
          </div>

          {/* 4. Payout Ledger OR Prop Compliance Roster Table */}
          {activeTab === 'PAYOUTS' ? (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-title">Funded Payout Ledger</div>
                  <div className="panel-subtitle">
                    Withdrawals &amp; challenge fee refunds across funded accounts
                  </div>
                </div>
                {fundedAccounts.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setPayoutAccount(fundedAccounts[0])}
                  >
                    + Log Payout
                  </button>
                )}
              </div>

              {payouts.length === 0 ? (
                <div className="desk-empty">
                  <div className="desk-empty-icon">
                    <Banknote size={18} />
                  </div>
                  <div className="desk-empty-title">No payouts logged yet</div>
                  <div className="desk-empty-desc">
                    Open any Funded account row and click &ldquo;Log Payout&rdquo; to record a
                    withdrawal.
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
                            <th>Account &amp; Firm</th>
                            <th className="num">Gross</th>
                            <th className="num">Split</th>
                            <th className="num">Net Received</th>
                            <th className="num">Fee Refund</th>
                            <th>Method</th>
                            <th>Status</th>
                            <th className="num" />
                          </tr>
                        </thead>
                        <tbody>
                          {payouts.map((po) => (
                            <tr key={po.id}>
                              <td className="mono-num">{po.payoutDate}</td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <BrandLogo name={po.propFirmName || 'PROP_ACCOUNT'} size={20} />
                                  <div>
                                    <strong>{po.accountName}</strong>
                                    <div className="muted" style={{ fontSize: '0.72rem' }}>
                                      {po.propFirmName || 'Prop Firm'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="num mono-num">
                                {formatCurrencyAmount(po.grossAmount, po.currency)}
                              </td>
                              <td className="num mono-num">{po.profitSplitPercent}%</td>
                              <td className="num mono-num tone-pos" style={{ fontWeight: 600 }}>
                                +{formatCurrencyAmount(po.netPayoutAmount, po.currency)}
                              </td>
                              <td className="num mono-num">
                                {po.feeRefundAmount > 0
                                  ? `+${formatCurrencyAmount(po.feeRefundAmount, po.currency)}`
                                  : '—'}
                              </td>
                              <td>{po.payoutMethod}</td>
                              <td>
                                <span
                                  className={`tag ${
                                    po.status === 'RECEIVED'
                                      ? 'tag-profit'
                                      : po.status === 'APPROVED'
                                        ? 'tag-info'
                                        : 'tag-caution'
                                  }`}
                                >
                                  {po.status}
                                </span>
                              </td>
                              <td className="num">
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => handleDeletePayout(po.id)}
                                  title="Delete payout"
                                  aria-label="Delete payout"
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="ledger-mobile-list" style={{ padding: '0 14px 14px' }}>
                    {payouts.map((po) => (
                      <div key={po.id} className="ledger-mobile-card">
                        <div className="ledger-mobile-head">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BrandLogo name={po.propFirmName || 'PROP_ACCOUNT'} size={20} />
                            <div>
                              <strong>{po.accountName}</strong>
                              <div className="muted mono-num" style={{ fontSize: '0.72rem' }}>
                                {po.payoutDate} · {po.payoutMethod}
                              </div>
                            </div>
                          </div>
                          <strong className="mono-num tone-pos">
                            +{formatCurrencyAmount(po.netPayoutAmount, po.currency)}
                          </strong>
                        </div>
                        <div className="ledger-mobile-meta">
                          <span className="tag">{po.profitSplitPercent}% split</span>
                          <span
                            className={`tag ${
                              po.status === 'RECEIVED'
                                ? 'tag-profit'
                                : po.status === 'APPROVED'
                                  ? 'tag-info'
                                  : 'tag-caution'
                            }`}
                          >
                            {po.status}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeletePayout(po.id)}
                            aria-label="Delete payout"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : filteredAccounts.length === 0 ? (
            <section className="panel desk-empty">
              <div className="desk-empty-icon">
                <Trophy size={18} />
              </div>
              <div className="desk-empty-title">No Prop Accounts In This View</div>
              <div className="desk-empty-desc">
                Launch a new FTMO, FundedNext, FundingPips, Topstep, or Apex evaluation to start
                tracking drawdown headroom and lifecycle rules.
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setPresetModalOpen(true)}
              >
                + Add Prop Account
              </button>
            </section>
          ) : (
            <section aria-label="Prop accounts compliance strips">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div>
                  <span className="panel-title">Prop Compliance Rulebooks</span>
                  <span className="panel-subtitle" style={{ marginLeft: 8 }}>
                    Click any rulebook strip to open the Cockpit
                  </span>
                </div>
                <span className="tag">{filteredAccounts.length} accounts</span>
              </div>

              <div className="prop-strip-stack">
                {filteredAccounts.map((acc) => {
                  const riskMeta = RISK_PILLS[acc.riskSignal] || RISK_PILLS.SAFE;
                  const isFunded =
                    acc.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED';
                  const targetPct = clampPct(acc.profitTargetPercent);
                  const barWidth =
                    acc.accountStatus === 'FAILED'
                      ? 100
                      : isFunded
                        ? clampPct(100 - (acc.maxDdUsedPercent ?? 0))
                        : targetPct;
                  const barCls =
                    acc.accountStatus === 'FAILED'
                      ? 'danger'
                      : isFunded
                        ? 'caution'
                        : '';

                  const riskTagCls =
                    acc.riskSignal === 'SAFE'
                      ? 'tag-profit'
                      : acc.riskSignal === 'CAUTION' || acc.riskSignal === 'FUNDED'
                        ? 'tag-caution'
                        : 'tag-loss';

                  return (
                    <article
                      key={acc.accountId}
                      className={`prop-rule-strip ${cockpitAccountId === acc.accountId ? 'active' : ''}`}
                      onClick={() => setCockpitAccountId(acc.accountId)}
                    >
                      <div className="prop-strip-id">
                        <BrandLogo name={acc.propFirmName} size={30} />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.94rem' }}>{acc.accountName}</strong>
                            <span className={`tag ${riskTagCls}`}>
                              <riskMeta.Icon size={11} aria-hidden="true" />
                              <span>{riskMeta.label}</span>
                            </span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.73rem', marginTop: 2 }}>
                            {acc.propFirmName}
                            {acc.planName ? ` · ${acc.planName}` : ''} · Attempt #{acc.resetCycle ?? 1} · {acc.tradingDaysCompleted}d
                          </div>
                        </div>
                      </div>

                      <div className="prop-strip-pipeline">
                        <MiniLifecycleLine acc={acc} />
                      </div>

                      <div className="prop-strip-progress">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 4 }}>
                          <span className="muted">{isFunded ? 'Buffer / Split' : 'Target Progress'}</span>
                          <span className="mono-num" style={{ fontWeight: 600 }}>
                            {isFunded ? (
                              <span className={acc.currentPhaseNetPnl >= 0 ? 'tone-pos' : 'tone-neg'}>
                                {formatMoney(acc.currentPhaseNetPnl, acc.currency, {
                                  signed: acc.currentPhaseNetPnl !== 0,
                                })}{' '}
                                ({Number(acc.rules?.profitSplitPercent ?? 80)}%)
                              </span>
                            ) : (
                              <>
                                {formatCurrencyAmount(acc.currentPhaseNetPnl, acc.currency)} /{' '}
                                {acc.profitTargetAmount
                                  ? formatCurrencyAmount(acc.profitTargetAmount, acc.currency)
                                  : '—'}
                                {acc.profitTargetPercent !== null ? ` (${acc.profitTargetPercent}%)` : ''}
                              </>
                            )}
                          </span>
                        </div>
                        <div className="meter-track">
                          <div className={`meter-fill ${barCls}`} style={{ width: `${barWidth}%` }} />
                        </div>
                      </div>

                      <div className="prop-strip-dd">
                        <div>
                          <span className="label-kicker">Daily DD Left</span>
                          <div className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                            {acc.dailyDdRoomLeft !== null
                              ? formatCurrencyAmount(acc.dailyDdRoomLeft, acc.currency)
                              : '—'}
                          </div>
                          {acc.dailyDdRoomLeft !== null && (
                            <div className="meter-track" style={{ height: 4, marginTop: 4 }}>
                              <div
                                className={`meter-fill ${
                                  clampPct(acc.dailyDdUsedPercent) >= 75
                                    ? 'danger'
                                    : clampPct(acc.dailyDdUsedPercent) >= 45
                                      ? 'caution'
                                      : ''
                                }`}
                                style={{ width: `${Math.max(4, clampPct(acc.dailyDdUsedPercent))}%` }}
                              />
                            </div>
                          )}
                        </div>
                        <div>
                          <span className="label-kicker">Max DD Left</span>
                          <div className="mono-num" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                            {acc.maxDdRoomLeft !== null
                              ? formatCurrencyAmount(acc.maxDdRoomLeft, acc.currency)
                              : '—'}
                          </div>
                          {acc.maxDdRoomLeft !== null && (
                            <div className="meter-track" style={{ height: 4, marginTop: 4 }}>
                              <div
                                className={`meter-fill ${
                                  clampPct(acc.maxDdUsedPercent) >= 75
                                    ? 'danger'
                                    : clampPct(acc.maxDdUsedPercent) >= 45
                                      ? 'caution'
                                      : ''
                                }`}
                                style={{ width: `${Math.max(4, clampPct(acc.maxDdUsedPercent))}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {presetModalOpen && (
        <AccountFormModal
          initialAccountType="PROP_CHALLENGE"
          onClose={() => setPresetModalOpen(false)}
          onSave={handleCreatePropAccount}
        />
      )}

      {cockpitAccount && (
        <PropAccountCockpitModal
          account={cockpitAccount}
          onClose={() => setCockpitAccountId(null)}
          onOpenLogPayout={(acc) => {
            setCockpitAccountId(null);
            setPayoutAccount(acc);
          }}
          onMarkBreached={handleMarkBreached}
          onResetChallenge={handleResetChallenge}
        />
      )}

      {payoutAccount && (
        <LogPayoutModal
          account={payoutAccount}
          onClose={() => setPayoutAccount(null)}
          onSave={handleLogPayout}
        />
      )}
    </div>
  );
}
