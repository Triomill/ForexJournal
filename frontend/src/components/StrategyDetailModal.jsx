import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, LogOut, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import SymbolIcon from './SymbolIcon.jsx';
import { SESSION_DISPLAY_MAP, parseRuleLines } from './StrategyFormModal.jsx';
import { formatCurrencyAmount, getStatusBadgeClass } from '../utils/formatters.js';

function formatSignedPnl(amount, currency = 'USD') {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return formatCurrencyAmount(amount, currency);
  const abs = formatCurrencyAmount(Math.abs(num), currency);
  if (num > 0) return `+${abs}`;
  if (num < 0) return `-${abs}`;
  return abs;
}

function getStrategyBadgeTone(name = '') {
  const palette = [
    { bg: 'rgba(56, 189, 248, 0.18)', border: 'rgba(56, 189, 248, 0.4)', color: '#38bdf8' },
    { bg: 'rgba(16, 185, 129, 0.18)', border: 'rgba(16, 185, 129, 0.4)', color: '#10b981' },
    { bg: 'rgba(168, 85, 247, 0.18)', border: 'rgba(168, 85, 247, 0.4)', color: '#c084fc' },
    { bg: 'rgba(245, 158, 11, 0.18)', border: 'rgba(245, 158, 11, 0.4)', color: '#fbbf24' },
    { bg: 'rgba(236, 72, 153, 0.18)', border: 'rgba(236, 72, 153, 0.4)', color: '#f472b6' },
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % palette.length;
  }
  return palette[hash];
}

function getPlaybookInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatRDisplay(rMultiple) {
  if (rMultiple === null || rMultiple === undefined || rMultiple === '') return '—';
  const num = Number(rMultiple);
  if (!Number.isFinite(num)) return '—';
  if (num > 0) return `+${num.toFixed(1)}R`;
  if (num < 0) return `-${Math.abs(num).toFixed(1)}R`;
  return '0R';
}

export default function StrategyDetailModal({
  strategy,
  currency = 'USD',
  onClose,
  onEdit,
  onToggleArchive,
  onDelete,
}) {
  const [recentTrades, setRecentTrades] = useState([]);
  const [loadingTrades, setLoadingTrades] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [checkedEntries, setCheckedEntries] = useState(() => new Set());
  const [checkedExits, setCheckedExits] = useState(() => new Set());

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    if (!strategy?.id) return undefined;

    setLoadingTrades(true);
    setConfirmDelete(false);
    setCheckedEntries(new Set());
    setCheckedExits(new Set());

    api.trades
      .list({
        strategyId: strategy.id,
        sortBy: 'tradeDate',
        sortOrder: 'desc',
        limit: 10,
      })
      .then((res) => {
        if (active) {
          setRecentTrades(res.data?.trades || []);
        }
      })
      .catch(() => {
        if (active) setRecentTrades([]);
      })
      .finally(() => {
        if (active) setLoadingTrades(false);
      });

    return () => {
      active = false;
    };
  }, [strategy?.id]);

  const entryChecklist = useMemo(
    () => parseRuleLines(strategy?.entryConditions),
    [strategy?.entryConditions]
  );
  const exitChecklist = useMemo(
    () => parseRuleLines(strategy?.exitConditions),
    [strategy?.exitConditions]
  );
  const riskChecklist = useMemo(
    () => [
      ...new Set([
        ...parseRuleLines(strategy?.tradingRules),
        ...parseRuleLines(strategy?.riskManagementRules),
      ]),
    ],
    [strategy?.tradingRules, strategy?.riskManagementRules]
  );

  if (!strategy) return null;

  const a = strategy.analytics || {};
  const totalTrades = Number(a.totalTrades ?? 0);
  const wins = Number(a.winningTrades ?? 0);
  const losses = Number(a.losingTrades ?? 0);
  const netNum = Number(a.netProfitLoss ?? 0);
  const pnlTone = netNum > 0 ? 'win' : netNum < 0 ? 'loss' : 'neutral';
  const profitFactorDisplay =
    wins > 0 && losses === 0 ? '∞' : a.profitFactor ?? '—';
  const badgeTone = getStrategyBadgeTone(strategy.name);

  function toggleChecklist(setFn, index) {
    setFn((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function handleArchiveToggle() {
    setSubmittingAction(true);
    try {
      await onToggleArchive(strategy);
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleConfirmedDelete() {
    setSubmittingAction(true);
    try {
      await onDelete(strategy.id);
      onClose();
    } finally {
      setSubmittingAction(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${strategy.name} playbook blueprint`}
      onClick={onClose}
    >
      <aside
        className="drawer-panel wide"
        style={{ padding: 20, overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Colored Badge + Top Actions */}
        <div className="playbook-detail-header">
          <div className="account-card-identity">
            <div
              className="playbook-monogram lg"
              style={{
                background: badgeTone.bg,
                borderColor: badgeTone.border,
                color: badgeTone.color,
              }}
              aria-hidden="true"
            >
              {getPlaybookInitials(strategy.name)}
            </div>
            <div className="account-card-titles">
              <div className="actions-row" style={{ gap: '0.5rem' }}>
                <h2 className="account-detail-title">{strategy.name}</h2>
                <span className={`badge ${getStatusBadgeClass(strategy.status)}`}>
                  {strategy.status}
                </span>
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', marginTop: '0.15rem' }}>
                Playbook Blueprint · {totalTrades} {totalTrades === 1 ? 'execution' : 'executions'}
              </p>
            </div>
          </div>

          <div className="actions-row" style={{ gap: '0.45rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onEdit(strategy)}
            >
              <span className="inline-flex-icon">
                <Pencil size={13} aria-hidden="true" />
                <span>Edit</span>
              </span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={submittingAction}
              onClick={handleArchiveToggle}
            >
              {strategy.status === 'ARCHIVED' ? 'Activate' : 'Archive'}
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={submittingAction}
              onClick={() => setConfirmDelete((prev) => !prev)}
            >
              <span className="inline-flex-icon">
                <Trash2 size={13} aria-hidden="true" />
                <span>Delete</span>
              </span>
            </button>
            <button
              type="button"
              className="ticket-close-btn"
              onClick={onClose}
              aria-label="Close playbook modal"
            >
              ×
            </button>
          </div>
        </div>

        {/* Inline Delete Confirmation */}
        {confirmDelete && (
          <div className="prop-breach-banner" style={{ marginTop: '0.85rem' }}>
            <div className="prop-breach-content">
              <strong>Delete &ldquo;{strategy.name}&rdquo;?</strong>
              <span>Historical trades remain safely stored in your journal.</span>
            </div>
            <div className="actions-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={submittingAction}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn prop-reset-btn btn-sm"
                disabled={submittingAction}
                onClick={handleConfirmedDelete}
              >
                {submittingAction ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        )}

        {/* 5-Cell Live Strategy Analytics Strip */}
        <div className="playbook-bento-5" style={{ marginTop: '1rem', marginBottom: '1rem' }}>
          <div className="ticket-spec-card">
            <span className="ticket-spec-label">Net P&amp;L</span>
            <strong className={`ticket-spec-val mono-num ${pnlTone}`}>
              {formatSignedPnl(a.netProfitLoss, currency)}
            </strong>
          </div>
          <div className="ticket-spec-card">
            <span className="ticket-spec-label">Win Rate (W/L)</span>
            <strong className="ticket-spec-val mono-num">
              {a.winRate !== null && a.winRate !== undefined ? `${a.winRate}%` : '—'}
              <span className="muted" style={{ fontSize: '0.74rem', fontWeight: 500, marginLeft: '0.35rem' }}>
                ({wins}W/{losses}L)
              </span>
            </strong>
          </div>
          <div className="ticket-spec-card">
            <span className="ticket-spec-label">Profit Factor</span>
            <strong className="ticket-spec-val mono-num">{profitFactorDisplay}</strong>
          </div>
          <div className="ticket-spec-card">
            <span className="ticket-spec-label">Avg Win / Avg Loss</span>
            <strong className="ticket-spec-val mono-num" style={{ fontSize: '0.84rem' }}>
              <span className="text-positive">
                {a.averageWin ? formatCurrencyAmount(a.averageWin, currency) : '—'}
              </span>
              {' / '}
              <span className="text-negative">
                {a.averageLoss ? formatCurrencyAmount(a.averageLoss, currency) : '—'}
              </span>
            </strong>
          </div>
          <div className="ticket-spec-card">
            <span className="ticket-spec-label">Total Trades</span>
            <strong className="ticket-spec-val mono-num">{totalTrades}</strong>
          </div>
        </div>

        {/* Strategy Thesis / Description */}
        {strategy.description && (
          <section className="account-detail-section">
            <span className="ticket-section-label">Strategy Thesis / Description</span>
            <div className="ticket-note-box">
              <p className="ticket-note-text">{strategy.description}</p>
            </div>
          </section>
        )}

        {/* Markets & Sessions */}
        <section className="account-detail-section">
          <div className="playbook-review-scope">
            <div>
              <span className="ticket-section-label">Markets</span>
              {strategy.applicablePairs?.length > 0 ? (
                <div className="actions-row" style={{ gap: '0.38rem' }}>
                  {strategy.applicablePairs.map((pair) => (
                    <span key={pair} className="sym-picker-chip">
                      <SymbolIcon symbol={pair} size={16} />
                      <span>{pair}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ fontSize: '0.83rem' }}>
                  All symbols
                </p>
              )}
            </div>

            <div>
              <span className="ticket-section-label">Sessions</span>
              {strategy.applicableSessions?.length > 0 ? (
                <div className="actions-row" style={{ gap: '0.35rem' }}>
                  {strategy.applicableSessions.map((sess) => (
                    <span key={sess} className="badge badge-info">
                      {SESSION_DISPLAY_MAP[sess] || sess}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ fontSize: '0.83rem' }}>
                  All sessions
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Structured Playbook Checklists */}
        <section className="account-detail-section">
          <div className="playbook-rules-grid">
            <div className="playbook-rule-box">
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <span className="ticket-spec-label">
                  <span className="inline-flex-icon">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>Entry Conditions</span>
                  </span>
                </span>
                {entryChecklist.length > 0 && (
                  <span className="muted" style={{ fontSize: '0.72rem' }}>
                    {checkedEntries.size}/{entryChecklist.length} checked
                  </span>
                )}
              </div>
              {entryChecklist.length === 0 ? (
                <p className="muted" style={{ fontSize: '0.82rem' }}>No entry conditions listed.</p>
              ) : (
                <ul className="playbook-interactive-checklist">
                  {entryChecklist.map((item, idx) => {
                    const isChecked = checkedEntries.has(idx);
                    return (
                      <li key={idx}>
                        <label className={`playbook-check-row ${isChecked ? 'checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleChecklist(setCheckedEntries, idx)}
                          />
                          <span>{item}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="playbook-rule-box">
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <span className="ticket-spec-label">
                  <span className="inline-flex-icon">
                    <LogOut size={13} aria-hidden="true" />
                    <span>Exit Conditions</span>
                  </span>
                </span>
                {exitChecklist.length > 0 && (
                  <span className="muted" style={{ fontSize: '0.72rem' }}>
                    {checkedExits.size}/{exitChecklist.length} checked
                  </span>
                )}
              </div>
              {exitChecklist.length === 0 ? (
                <p className="muted" style={{ fontSize: '0.82rem' }}>No exit conditions listed.</p>
              ) : (
                <ul className="playbook-interactive-checklist">
                  {exitChecklist.map((item, idx) => {
                    const isChecked = checkedExits.has(idx);
                    return (
                      <li key={idx}>
                        <label className={`playbook-check-row ${isChecked ? 'checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleChecklist(setCheckedExits, idx)}
                          />
                          <span>{item}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div className="playbook-rule-box" style={{ marginTop: '0.7rem' }}>
            <span className="ticket-spec-label">
              <span className="inline-flex-icon">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Trading &amp; Risk Rules</span>
              </span>
            </span>
            {riskChecklist.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.82rem' }}>No trading or risk rules listed.</p>
            ) : (
              <ul className="playbook-preview-list">
                {riskChecklist.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Recent Trades Using This Strategy */}
        <section className="account-detail-section" style={{ marginBottom: 0 }}>
          <span className="ticket-section-label">Recent Trades Using This Strategy</span>
          {loadingTrades ? (
            <p className="muted" style={{ fontSize: '0.84rem' }}>
              Loading strategy trades...
            </p>
          ) : recentTrades.length === 0 ? (
            <p className="muted" style={{ fontSize: '0.84rem' }}>
              No trades linked to this strategy yet.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="journal-table playbook-trades-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>SYMBOL</th>
                    <th>DIRECTION</th>
                    <th>RR</th>
                    <th className="align-right">P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTrades.map((t) => {
                    const tNet = Number(t.netResult ?? 0);
                    const tCurr = t.currency || t.accountCurrency || currency;
                    const tTone =
                      t.status === 'OPEN'
                        ? 'muted'
                        : tNet > 0
                          ? 'pos'
                          : tNet < 0
                            ? 'neg'
                            : 'muted';
                    const isLong = t.position === 'BUY';
                    const rNum = Number(t.rMultiple);
                    const rTone =
                      !Number.isFinite(rNum) || rNum === 0
                        ? 'muted'
                        : rNum > 0
                          ? 'pos'
                          : 'neg';

                    return (
                      <tr key={t.id}>
                        <td className="mono-num" style={{ fontSize: '0.82rem' }}>
                          {String(t.tradeDate).slice(0, 10)}
                        </td>
                        <td>
                          <div className="actions-row" style={{ gap: '0.45rem', flexWrap: 'nowrap' }}>
                            <SymbolIcon symbol={t.pair} size={20} />
                            <strong>{t.pair}</strong>
                          </div>
                        </td>
                        <td>
                          <span className={`journal-pos-pill ${isLong ? 'long' : 'short'}`}>
                            {isLong ? 'LONG' : 'SHORT'}
                          </span>
                        </td>
                        <td>
                          <span className={`journal-rr-val mono-num ${rTone}`}>
                            {formatRDisplay(t.rMultiple)}
                          </span>
                        </td>
                        <td className="align-right">
                          <span className={`journal-pnl-val mono-num ${tTone}`}>
                            {t.status === 'OPEN'
                              ? 'OPEN'
                              : formatSignedPnl(t.netResult, tCurr)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
