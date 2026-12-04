import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trophy, Zap } from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import AccountDetailModal from '../components/AccountDetailModal.jsx';
import AccountFormModal from '../components/AccountFormModal.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import { Wallet } from 'lucide-react';
import {
  formatAccountTypeLabel,
  formatCurrencyAmount,
} from '../utils/formatters.js';

function formatSignedPnl(amount, currency = 'USD') {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return formatCurrencyAmount(amount, currency);
  const abs = formatCurrencyAmount(Math.abs(num), currency);
  if (num > 0) return `+${abs}`;
  if (num < 0) return `-${abs}`;
  return abs;
}

function getCompactCardTag(account) {
  const rules = account.propFirmRules;
  if (account.accountType === 'PROP_FUNDED') {
    return rules?.challengeType === 'INSTANT'
      ? { label: 'Instant Funded', Icon: Zap }
      : { label: 'Funded', Icon: Trophy };
  }
  if (account.accountType === 'PROP_CHALLENGE') {
    const phase = rules?.currentPhase || 'PHASE_1';
    if (phase === 'FUNDED') {
      return rules?.challengeType === 'INSTANT'
        ? { label: 'Instant Funded', Icon: Zap }
        : { label: 'Funded', Icon: Trophy };
    }
    if (phase === 'PHASE_2') return { label: 'Phase 2', Icon: null };
    const hasPhase2 = Number(rules?.phase2TargetAmount ?? 0) > 0;
    return { label: hasPhase2 ? 'Phase 1' : '1-Step Eval', Icon: null };
  }
  return { label: formatAccountTypeLabel(account.accountType), Icon: null };
}

export default function AccountsPage() {
  const {
    accounts,
    loading,
    error,
    selectedAccountId,
    setSelectedAccountId,
    createAccount,
    updateAccount,
    resetChallenge,
    archiveAccount,
    deleteAccount,
  } = useAccounts();

  const [typeFilter, setTypeFilter] = useState('');
  const [showArchived, setShowArchived] = useState(true);
  const [actionError, setActionError] = useState(null);
  const [evaluationsMap, setEvaluationsMap] = useState(() => new Map());
  const [resettingAccountId, setResettingAccountId] = useState(null);

  const [detailAccountId, setDetailAccountId] = useState(null);
  const [modalState, setModalState] = useState({ open: false, account: null, tab: 'general' });
  const [deleteConfirmAccount, setDeleteConfirmAccount] = useState(null);

  const hasPropAccounts = useMemo(
    () =>
      accounts.some(
        (a) => a.accountType === 'PROP_CHALLENGE' || a.accountType === 'PROP_FUNDED'
      ),
    [accounts]
  );

  const loadPropEvaluations = useCallback(async () => {
    if (!hasPropAccounts) {
      setEvaluationsMap(new Map());
      return;
    }
    try {
      const res = await api.propFirms.evaluations();
      const map = new Map();
      for (const ev of res.data?.evaluations || []) {
        map.set(ev.accountId, ev);
      }
      setEvaluationsMap(map);
    } catch {
      // Fallback to account.propFirmRules metadata when evaluations fail
    }
  }, [hasPropAccounts]);

  useEffect(() => {
    loadPropEvaluations();
  }, [loadPropEvaluations]);

  useEffect(() => {
    function handleRefresh() {
      loadPropEvaluations();
    }
    window.addEventListener('forex-journal:trade-saved', handleRefresh);
    return () => window.removeEventListener('forex-journal:trade-saved', handleRefresh);
  }, [loadPropEvaluations]);

  const filteredAccounts = accounts.filter((acc) => {
    if (!showArchived && acc.status === 'ARCHIVED') return false;
    if (typeFilter && acc.accountType !== typeFilter) return false;
    return true;
  });

  const detailAccount = useMemo(
    () => accounts.find((acc) => acc.id === detailAccountId) || null,
    [accounts, detailAccountId]
  );

  const summary = useMemo(() => {
    const active = accounts.filter((a) => a.status !== 'ARCHIVED');
    const prop = active.filter(
      (a) => a.accountType === 'PROP_CHALLENGE' || a.accountType === 'PROP_FUNDED'
    );
    const personal = active.filter(
      (a) => a.accountType === 'LIVE' || a.accountType === 'DEMO'
    );
    const failed = active.filter((a) => a.status === 'FAILED').length;
    return {
      totalActive: active.length,
      propCount: prop.length,
      personalCount: personal.length,
      failedCount: failed,
    };
  }, [accounts]);

  async function handleSaveModal(payload) {
    if (modalState.account) {
      await updateAccount(modalState.account.id, payload);
      await loadPropEvaluations();
    } else {
      await createAccount(payload);
    }
  }

  async function handleArchiveAccount(account) {
    setActionError(null);
    try {
      await archiveAccount(account.id);
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function handleResetChallenge(accountId) {
    setActionError(null);
    setResettingAccountId(accountId);
    try {
      await resetChallenge(accountId);
      await loadPropEvaluations();
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setResettingAccountId(null);
    }
  }

  async function handleDeleteAccount(account, confirmWithTrades = false) {
    setActionError(null);
    try {
      await deleteAccount(account.id, confirmWithTrades);
      setDeleteConfirmAccount(null);
      if (detailAccountId === account.id) {
        setDetailAccountId(null);
      }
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

  return (
    <div className="ledger-workbench">
      {/* Accounts Directory Masthead */}
      <header className="fx-module-banner fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--accent-primary)' }}>
            Portfolio Directory &amp; Rule Limits
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
            Trading Books &amp; Risk Configuration
          </h2>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Manage Live, Demo, Prop Challenge, and Prop Funded books—each with isolated
            currencies, risk limits, and challenge reset cycles.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag mono-num">{summary.totalActive} Active</span>
          <span className="tag mono-num">{summary.personalCount} Personal</span>
          <span className="tag mono-num">{summary.propCount} Prop</span>
          {summary.failedCount > 0 && (
            <span className="tag tag-loss mono-num">{summary.failedCount} Breached</span>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setModalState({ open: true, account: null, tab: 'general' })}
          >
            <Plus size={14} />
            <span>New Account</span>
          </button>
        </div>
      </header>

      {/* Filter & Create Toolbar */}
      <section className="ledger-filter-bar" aria-label="Accounts toolbar">
        <div className="ledger-filter-group">
          <div className="seg-control" role="group" aria-label="Filter by account type">
            {[
              { value: '', label: 'All' },
              { value: 'LIVE', label: 'Live' },
              { value: 'DEMO', label: 'Demo' },
              { value: 'PROP_CHALLENGE', label: 'Prop Eval' },
              { value: 'PROP_FUNDED', label: 'Funded' },
            ].map((opt) => (
              <button
                key={opt.value || 'ALL'}
                type="button"
                className={`seg-btn ${typeFilter === opt.value ? 'active' : ''}`}
                onClick={() => setTypeFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            <span>Show archived</span>
          </label>
        </div>

        <div className="ledger-filter-group">
          <span className="muted mono-num" style={{ fontSize: '0.76rem' }}>
            {filteredAccounts.length} shown
          </span>
        </div>
      </section>

      {(error || actionError) && <div className="desk-alert error">{error || actionError}</div>}

      {/* Portfolio Directory (Grouped Personal vs. Prop Cards — distinct from Ledger tables) */}
      <section aria-label="Accounts roster">
        {loading ? (
          <div className="panel desk-empty">
            <div className="desk-empty-desc">Loading trading accounts…</div>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="panel desk-empty">
            <div className="desk-empty-icon">
              <Wallet size={18} />
            </div>
            <div className="desk-empty-title">No trading accounts match filters</div>
            <div className="desk-empty-desc">
              Create a Live, Demo, or Prop Firm account to track equity, risk guardrails, and
              executions.
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setModalState({ open: true, account: null, tab: 'general' })}
            >
              + New Account
            </button>
          </div>
        ) : (
          <div className="acc-directory-grid">
            {filteredAccounts.map((acc) => {
              const pnlNum = Number(acc.netProfitLoss);
              const isActiveSelection = selectedAccountId === acc.id;
              const totalTrades = (acc.totalClosedTrades ?? 0) + (acc.openTradesCount ?? 0);
              const compactTag = getCompactCardTag(acc);
              const subtitle = acc.brokerOrFirmName || formatAccountTypeLabel(acc.accountType);
              const statusTagClass =
                acc.status === 'ACTIVE'
                  ? 'tag-profit'
                  : acc.status === 'FAILED'
                    ? 'tag-loss'
                    : acc.status === 'SUSPENDED'
                      ? 'tag-caution'
                      : '';
              const startBal = Number(acc.startingBalance || 0);
              const retPct = startBal > 0 ? ((pnlNum / startBal) * 100).toFixed(1) : '0.0';
              const propEval = evaluationsMap.get(acc.id);
              const stripeColor =
                acc.accountType === 'LIVE'
                  ? 'var(--mod-capital)'
                  : acc.accountType === 'DEMO'
                    ? 'var(--accent-primary)'
                    : acc.accountType === 'PROP_FUNDED'
                      ? 'var(--mod-strategy)'
                      : 'var(--mod-prop)';

              let meterLabel = 'Capital Trajectory';
              let meterValueText = `${pnlNum >= 0 ? '+' : ''}${retPct}% ROI`;
              let meterFillPct = Math.min(100, Math.max(4, Math.abs(Number(retPct)) * 5));
              let meterTone = pnlNum < 0 ? 'var(--loss)' : stripeColor;

              if (propEval && propEval.targetAmount > 0 && acc.accountType === 'PROP_CHALLENGE') {
                const rawProg = Math.max(0, Number(propEval.profitTargetProgressPercent || 0));
                meterLabel = 'Evaluation Target';
                meterValueText = `${rawProg.toFixed(1)}%`;
                meterFillPct = Math.min(100, Math.max(3, rawProg));
                meterTone = rawProg >= 100 ? 'var(--profit)' : 'var(--mod-prop)';
              } else if (propEval && Number(propEval.maxDdLimit || 0) > 0) {
                const usedPct = Math.min(100, Math.max(0, Number(propEval.maxDdUsedPercent || 0)));
                meterLabel = 'Max DD Buffer Used';
                meterValueText = `${usedPct.toFixed(1)}%`;
                meterFillPct = Math.max(3, usedPct);
                meterTone = usedPct >= 75 ? 'var(--loss)' : usedPct >= 45 ? 'var(--warning)' : 'var(--mod-strategy)';
              }

              return (
                <article
                  key={acc.id}
                  className={`acc-book-card ${isActiveSelection ? 'is-scoped' : ''}`}
                  style={{ borderLeft: `4px solid ${stripeColor}` }}
                  onClick={() => setDetailAccountId(acc.id)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetailAccountId(acc.id);
                    }
                  }}
                >
                  <div className="acc-book-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <BrandLogo
                        name={
                          acc.brokerOrFirmName ||
                          (acc.accountType === 'LIVE' || acc.accountType === 'DEMO'
                            ? 'LIVE_ACCOUNT'
                            : 'PROP_ACCOUNT')
                        }
                        size={30}
                      />
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ display: 'block', fontSize: '0.94rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {acc.accountName}
                        </strong>
                        <span className="muted" style={{ fontSize: '0.73rem' }}>
                          {subtitle} · {acc.currency}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span className={`tag ${statusTagClass}`}>{acc.status}</span>
                    </div>
                  </div>

                  <div className="acc-book-balance">
                    <div>
                      <span className="label-kicker">Current Balance</span>
                      <div className="mono-num" style={{ fontSize: '1.28rem', fontWeight: 700, marginTop: 2 }}>
                        {formatCurrencyAmount(acc.currentBalance, acc.currency)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="label-kicker">Net P/L</span>
                      <div
                        className={`mono-num ${
                          pnlNum > 0 ? 'tone-pos' : pnlNum < 0 ? 'tone-neg' : 'muted'
                        }`}
                        style={{ fontSize: '0.98rem', fontWeight: 600, marginTop: 2 }}
                      >
                        {formatSignedPnl(acc.netProfitLoss, acc.currency)} ({pnlNum > 0 ? '+' : ''}{retPct}%)
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                      }}
                    >
                      <span className="muted">{meterLabel}</span>
                      <span className="mono-num" style={{ fontWeight: 600 }}>
                        {meterValueText}
                      </span>
                    </div>
                    <div className="meter-track" style={{ height: 6 }}>
                      <div
                        className="meter-fill"
                        style={{
                          width: `${meterFillPct}%`,
                          background: meterTone,
                        }}
                      />
                    </div>
                  </div>

                  <div className="acc-book-foot">
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span
                        className={`tag ${
                          compactTag.label.includes('Funded')
                            ? 'tag-caution'
                            : acc.accountType === 'PROP_CHALLENGE'
                              ? 'tag-info'
                              : ''
                        }`}
                      >
                        {compactTag.Icon && <compactTag.Icon size={11} />}
                        <span>{compactTag.label}</span>
                      </span>
                      <span className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                        {totalTrades} trades
                      </span>
                    </div>

                    <button
                      type="button"
                      className={`btn btn-sm ${isActiveSelection ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAccountId(isActiveSelection ? AGGREGATED_ACCOUNT_MODE : acc.id);
                      }}
                    >
                      {isActiveSelection ? 'Scoped ✓' : 'Scope Book'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {detailAccount && (
        <AccountDetailModal
          account={detailAccount}
          evaluation={evaluationsMap.get(detailAccount.id) || null}
          isActiveSelection={selectedAccountId === detailAccount.id}
          resetting={resettingAccountId === detailAccount.id}
          onClose={() => setDetailAccountId(null)}
          onToggleActive={(acc) =>
            setSelectedAccountId(selectedAccountId === acc.id ? AGGREGATED_ACCOUNT_MODE : acc.id)
          }
          onEdit={(acc, tab) => setModalState({ open: true, account: acc, tab })}
          onResetChallenge={handleResetChallenge}
          onArchive={handleArchiveAccount}
          onDelete={(acc) => handleDeleteAccount(acc, false)}
        />
      )}

      {modalState.open && (
        <AccountFormModal
          account={modalState.account}
          initialTab={modalState.tab}
          onClose={() => setModalState({ open: false, account: null, tab: 'general' })}
          onSave={handleSaveModal}
        />
      )}

      {deleteConfirmAccount && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Account Deletion"
        >
          <div className="panel panel-pad" style={{ maxWidth: 440, width: '100%' }}>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Account Contains Recorded Trades</h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 16 }}>
              <strong>{deleteConfirmAccount.account.accountName}</strong> has{' '}
              <strong>{deleteConfirmAccount.tradeCount}</strong> recorded trade(s). Archiving
              preserves all historical analytics, whereas permanent deletion erases the account
              and its trades.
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
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  await handleArchiveAccount(deleteConfirmAccount.account);
                  setDeleteConfirmAccount(null);
                }}
              >
                Archive Instead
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
