import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus, Scale, X } from 'lucide-react';
import { formatAccountTypeLabel, formatCurrencyAmount } from '../../utils/formatters.js';

const CASHFLOW_METHODS = [
  'Bank Transfer',
  'USDT / Crypto',
  'Card',
  'Broker Transfer',
  'Other',
];

export default function CashflowQuickModal({
  accounts = [],
  defaultAccountId = null,
  defaultFlowType = 'DEPOSIT',
  privacyMode = false,
  onClose,
  onSave,
}) {
  const activeAccounts = accounts.filter((a) => a.status !== 'ARCHIVED');
  const [accountId, setAccountId] = useState(
    defaultAccountId || activeAccounts[0]?.accountId || ''
  );
  const [flowType, setFlowType] = useState(defaultFlowType);
  const [amount, setAmount] = useState('');
  const [flowDate, setFlowDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('Bank Transfer');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedAcc = activeAccounts.find((a) => a.accountId === accountId) || null;
  const currency = selectedAcc?.currency || 'USD';

  const projectedBalance = useMemo(() => {
    const cur = Number(selectedAcc?.currentBalance ?? 0);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt === 0) return cur;
    if (flowType === 'DEPOSIT') return cur + Math.abs(amt);
    if (flowType === 'WITHDRAWAL') return cur - Math.abs(amt);
    return cur + amt;
  }, [selectedAcc, amount, flowType]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!accountId) {
      setError('Select a personal account first.');
      return;
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num === 0) {
      setError('Enter a valid non-zero amount.');
      return;
    }
    if (flowType !== 'ADJUSTMENT' && num < 0) {
      setError('Deposit and withdrawal amounts must be positive.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(accountId, {
        flowType,
        amount: num.toFixed(2),
        flowDate,
        method,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to record cashflow.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Log Account Cashflow"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>Record Cashflow</h2>
            <p className="muted" style={{ fontSize: '0.8rem', margin: '0.2rem 0 0' }}>
              Deposits, withdrawals, and balance adjustments update equity without distorting pure trading P/L.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {error && <div className="alert alert-error">{error}</div>}

          <div className="bt-seg-group" role="group" aria-label="Cashflow type">
            <button
              type="button"
              className={`bt-seg-btn${flowType === 'DEPOSIT' ? ' active win' : ''}`}
              onClick={() => setFlowType('DEPOSIT')}
            >
              <span className="inline-flex-icon">
                <Plus size={14} aria-hidden="true" />
                <span>Deposit</span>
              </span>
            </button>
            <button
              type="button"
              className={`bt-seg-btn${flowType === 'WITHDRAWAL' ? ' active loss' : ''}`}
              onClick={() => setFlowType('WITHDRAWAL')}
            >
              <span className="inline-flex-icon">
                <ArrowUpRight size={14} aria-hidden="true" />
                <span>Withdrawal</span>
              </span>
            </button>
            <button
              type="button"
              className={`bt-seg-btn${flowType === 'ADJUSTMENT' ? ' active' : ''}`}
              onClick={() => setFlowType('ADJUSTMENT')}
            >
              <span className="inline-flex-icon">
                <Scale size={14} aria-hidden="true" />
                <span>Adjustment</span>
              </span>
            </button>
          </div>

          <label>
            <span>Personal Account</span>
            <select
              className="select"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
            >
              {activeAccounts.map((acc) => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.accountName} ({formatAccountTypeLabel(acc.accountType)} · {acc.currency})
                </option>
              ))}
            </select>
          </label>

          <div className="form-row">
            <label>
              <span>
                Amount ({currency}){flowType === 'ADJUSTMENT' ? ' (+/-)' : ''}
              </span>
              <input
                type="number"
                step="0.01"
                min={flowType === 'ADJUSTMENT' ? undefined : '0.01'}
                className="input"
                placeholder={flowType === 'ADJUSTMENT' ? '-50.00 or 100.00' : '1000.00'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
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

          <label>
            <span>Method</span>
            <select
              className="select"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {CASHFLOW_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <div className="prop-net-preview">
            <div>
              <span className="muted" style={{ fontSize: '0.78rem', display: 'block' }}>
                Projected Account Balance
              </span>
              <strong className="mono-num" style={{ fontSize: '1.05rem' }}>
                {privacyMode ? '••••••' : formatCurrencyAmount(projectedBalance, currency)}
              </strong>
            </div>
            <span
              className={`badge ${
                flowType === 'DEPOSIT'
                  ? 'badge-profit'
                  : flowType === 'WITHDRAWAL'
                    ? 'badge-warning'
                    : 'badge-info'
              }`}
            >
              {flowType}
            </span>
          </div>

          <label>
            <span>Notes (optional)</span>
            <input
              type="text"
              className="input"
              placeholder="e.g. Monthly profit sweep or broker rebate"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : `Record ${flowType.toLowerCase()}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
