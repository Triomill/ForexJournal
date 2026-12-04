import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import PropLifecyclePanel, { getPropPhaseBadgeLabel } from './PropLifecyclePanel.jsx';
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

export default function AccountDetailModal({
  account,
  evaluation = null,
  isActiveSelection = false,
  resetting = false,
  onClose,
  onToggleActive,
  onEdit,
  onResetChallenge,
  onArchive,
  onDelete,
}) {
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!account) return null;

  const isProp =
    account.accountType === 'PROP_CHALLENGE' || account.accountType === 'PROP_FUNDED';
  const pnlNum = Number(account.netProfitLoss ?? 0);
  const rs = account.riskSettings;

  const riskItems = [
    rs?.maxDailyLossAmount && {
      label: 'Max Daily Loss',
      value: formatCurrencyAmount(rs.maxDailyLossAmount, account.currency),
    },
    rs?.maxDailyLossPercent && {
      label: 'Max Daily Loss (%)',
      value: `${rs.maxDailyLossPercent}%`,
    },
    rs?.maxWeeklyLossAmount && {
      label: 'Max Weekly Loss',
      value: formatCurrencyAmount(rs.maxWeeklyLossAmount, account.currency),
    },
    rs?.maxOverallDrawdownAmount && {
      label: 'Max Overall Drawdown',
      value: formatCurrencyAmount(rs.maxOverallDrawdownAmount, account.currency),
    },
    rs?.maxOverallDrawdownPercent && {
      label: 'Max Overall DD (%)',
      value: `${rs.maxOverallDrawdownPercent}%`,
    },
    rs?.maxRiskPerTradePercent && {
      label: 'Max Risk / Trade (%)',
      value: `${rs.maxRiskPerTradePercent}%`,
    },
    rs?.maxRiskPerTradeAmount && {
      label: 'Max Risk / Trade ($)',
      value: formatCurrencyAmount(rs.maxRiskPerTradeAmount, account.currency),
    },
    rs?.maxTradesPerDay && {
      label: 'Max Trades / Day',
      value: String(rs.maxTradesPerDay),
    },
    rs?.maxConsecutiveLosses && {
      label: 'Max Consecutive Losses',
      value: String(rs.maxConsecutiveLosses),
    },
    rs?.minRiskRewardTarget && {
      label: 'Min R:R Target',
      value: `${rs.minRiskRewardTarget}R`,
    },
  ].filter(Boolean);

  const statusTagClass =
    account.status === 'ACTIVE'
      ? 'tag-profit'
      : account.status === 'FAILED'
        ? 'tag-loss'
        : account.status === 'SUSPENDED'
          ? 'tag-caution'
          : '';

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${account.accountName} details`}
      onClick={onClose}
    >
      <aside className="drawer-panel wide" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <BrandLogo
              name={
                account.brokerOrFirmName ||
                (account.accountType === 'LIVE' || account.accountType === 'DEMO'
                  ? 'LIVE_ACCOUNT'
                  : 'PROP_ACCOUNT')
              }
              size={34}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.98rem' }}>{account.accountName}</strong>
                <span className={`tag ${statusTagClass}`}>{account.status}</span>
                {isProp && account.propFirmRules && (
                  <span
                    className={`tag ${
                      account.status === 'FAILED'
                        ? 'tag-loss'
                        : account.accountType === 'PROP_FUNDED'
                          ? 'tag-caution'
                          : 'tag-info'
                    }`}
                  >
                    {getPropPhaseBadgeLabel(account)}
                  </span>
                )}
                {isActiveSelection && <span className="tag tag-info">Scoped</span>}
              </div>
              <div className="muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                {formatAccountTypeLabel(account.accountType)}
                {account.brokerOrFirmName ? ` · ${account.brokerOrFirmName}` : ''}
                {account.connectionMethod === 'MT5_AUTO' ? ' · MT5 Auto-Sync' : ' · Manual'}
                {` · ${account.currency}`}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="desk-icon-btn"
            onClick={onClose}
            aria-label="Close account details"
          >
            <X size={15} />
          </button>
        </header>

        <div className="drawer-body">
          {/* Core Account Balance & Trade Stats */}
          <div className="metric-strip cols-4">
            <div className="metric-cell">
              <span className="metric-label">Starting</span>
              <strong className="metric-value" style={{ fontSize: '0.98rem' }}>
                {formatCurrencyAmount(account.startingBalance, account.currency)}
              </strong>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Balance</span>
              <strong className="metric-value" style={{ fontSize: '0.98rem' }}>
                {formatCurrencyAmount(account.currentBalance, account.currency)}
              </strong>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Net P/L</span>
              <strong
                className={`metric-value ${
                  pnlNum > 0 ? 'tone-pos' : pnlNum < 0 ? 'tone-neg' : ''
                }`}
                style={{ fontSize: '0.98rem' }}
              >
                {formatSignedPnl(account.netProfitLoss, account.currency)}
              </strong>
            </div>
            <div className="metric-cell">
              <span className="metric-label">Closed / Open</span>
              <strong className="metric-value" style={{ fontSize: '0.98rem' }}>
                {account.totalClosedTrades} / {account.openTradesCount}
              </strong>
            </div>
          </div>

          {/* Prop Firm Lifecycle & Progress */}
          {isProp && (
            <section className="panel panel-pad">
              <div className="label-kicker" style={{ marginBottom: 10 }}>
                Prop Firm Lifecycle &amp; Rule Progress
              </div>
              <PropLifecyclePanel
                account={account}
                evaluation={evaluation}
                onResetChallenge={onResetChallenge}
                resetting={resetting}
              />
            </section>
          )}

          {/* Risk Limits */}
          <section className="panel panel-pad">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
              }}
            >
              <span className="label-kicker">Risk Management Limits</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEdit(account, 'risk')}
              >
                Configure Limits
              </button>
            </div>

            {riskItems.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.8rem' }}>
                No custom account risk limits configured.
              </p>
            ) : (
              <div className="inspector-kv-grid">
                {riskItems.map((item) => (
                  <div key={item.label} className="inspector-kv-cell">
                    <span className="inspector-kv-label">{item.label}</span>
                    <strong className="inspector-kv-val mono-num">{item.value}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Connection / Notes */}
          {(account.mt5Login || account.mt5Server || account.notes) && (
            <section className="panel panel-pad">
              {account.mt5Login && (
                <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 6 }}>
                  MT5 Connection: Login <strong className="mono-num">{account.mt5Login}</strong>
                  {account.mt5Server ? ` · Server ${account.mt5Server}` : ''}
                </p>
              )}
              {account.notes && (
                <div style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>{account.notes}</div>
              )}
            </section>
          )}
        </div>

        <footer className="drawer-foot" style={{ flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${isActiveSelection ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onToggleActive(account)}
            >
              {isActiveSelection ? (
                <>
                  <Check size={13} strokeWidth={2.5} />
                  <span>Active Scope</span>
                </>
              ) : (
                'Set Active Scope'
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onEdit(account, 'general')}
            >
              Edit
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onEdit(account, 'risk')}
            >
              Risk Limits
            </button>
            {isProp && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEdit(account, 'prop')}
              >
                Prop Rules
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {account.status !== 'ARCHIVED' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onArchive(account)}
              >
                Archive
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onDelete(account)}
            >
              Delete
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
