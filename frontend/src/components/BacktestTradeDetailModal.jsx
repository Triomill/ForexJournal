import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import AuthenticatedImage from './AuthenticatedImage.jsx';
import SymbolIcon from './SymbolIcon.jsx';
import { BACKTEST_SESSION_LABELS } from './BacktestTradeModal.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

export default function BacktestTradeDetailModal({
  session,
  trade,
  currency = 'USD',
  onClose,
  onEdit,
  onDelete,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [zoomShot, setZoomShot] = useState(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (zoomShot) setZoomShot(null);
        else onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, zoomShot]);

  if (!trade || !session) return null;

  const isLong = trade.position === 'BUY';
  const shots = Array.isArray(trade.screenshots) ? trade.screenshots : [];
  const emotions = Array.isArray(trade.emotions) ? trade.emotions : [];

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDelete(trade.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div
        className="drawer-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Backtest execution ticket ${trade.symbol}`}
        onClick={onClose}
      >
        <aside
          className="drawer-panel wide"
          style={{ padding: 20, overflowY: 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Execution Ticket Header */}
          <div className="playbook-detail-header">
            <div className="actions-row" style={{ gap: '0.75rem' }}>
              <SymbolIcon symbol={trade.symbol} size={40} />
              <div>
                <div className="actions-row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.22rem' }}>{trade.symbol}</h2>
                  <span className={`badge ${isLong ? 'badge-profit' : 'badge-loss'}`}>
                    {isLong ? '▲ LONG' : '▼ SHORT'}
                  </span>
                  <span
                    className={`badge ${
                      trade.outcome === 'WIN'
                        ? 'badge-profit'
                        : trade.outcome === 'LOSS'
                          ? 'badge-loss'
                          : trade.outcome === 'MISSED'
                            ? 'badge-neutral'
                            : 'badge-info'
                    }`}
                  >
                    {trade.outcome === 'BREAK_EVEN' ? 'BE' : trade.outcome}
                  </span>
                </div>
                <p className="muted" style={{ margin: '0.18rem 0 0', fontSize: '0.82rem' }}>
                  {trade.tradeDate} ·{' '}
                  {trade.tradingSession
                    ? BACKTEST_SESSION_LABELS[trade.tradingSession] || trade.tradingSession
                    : 'No session'}{' '}
                  · {session.name}
                </p>
              </div>
            </div>

            <div className="actions-row" style={{ gap: '0.45rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEdit(trade)}
              >
                <span className="inline-flex-icon">
                  <Pencil size={13} aria-hidden="true" />
                  <span>Edit Trade</span>
                </span>
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={deleting}
                onClick={() => setConfirmDelete((p) => !p)}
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
                aria-label="Close ticket"
              >
                ×
              </button>
            </div>
          </div>

          {confirmDelete && (
            <div className="prop-breach-banner" style={{ marginTop: '0.85rem' }}>
              <div className="prop-breach-content">
                <strong>Delete this backtest trade?</strong>
                <span>Session equity curve and stats will recalculate immediately.</span>
              </div>
              <div className="actions-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          )}

          {/* Core Telemetry Strip */}
          <div className="playbook-bento-5" style={{ marginTop: '0.95rem' }}>
            <div className="playbook-rule-box">
              <span className="ticket-spec-label">Simulated P&amp;L</span>
              <strong
                className={
                  trade.simulatedPnl > 0
                    ? 'text-profit'
                    : trade.simulatedPnl < 0
                      ? 'text-loss'
                      : ''
                }
              >
                {formatCurrencyAmount(trade.simulatedPnl, currency, {
                  signed: trade.simulatedPnl !== 0,
                })}
              </strong>
            </div>

            <div className="playbook-rule-box">
              <span className="ticket-spec-label">R-Multiple</span>
              <strong
                className={
                  trade.rMultiple > 0 ? 'text-profit' : trade.rMultiple < 0 ? 'text-loss' : ''
                }
              >
                {trade.rMultiple > 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
              </strong>
            </div>

            <div className="playbook-rule-box">
              <span className="ticket-spec-label">Rule Discipline</span>
              <strong className={trade.followedRules ? 'text-profit' : 'text-loss'}>
                {trade.followedRules ? (
                  <span className="inline-flex-icon">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Followed</span>
                  </span>
                ) : (
                  <span className="inline-flex-icon">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>Broke Rule</span>
                  </span>
                )}
              </strong>
            </div>

            <div className="playbook-rule-box">
              <span className="ticket-spec-label">Trade Grade</span>
              <strong>{trade.tradeGrade || '—'}</strong>
            </div>

            <div className="playbook-rule-box">
              <span className="ticket-spec-label">Confidence</span>
              <strong>
                {trade.entryConfidence !== null && trade.entryConfidence !== undefined
                  ? `${trade.entryConfidence}/100`
                  : '—'}
              </strong>
            </div>
          </div>

          {/* Emotions & Notes */}
          {(emotions.length > 0 || trade.notes) && (
            <div className="playbook-review-card" style={{ marginTop: '0.95rem' }}>
              {emotions.length > 0 && (
                <div>
                  <span className="ticket-spec-label">Psychology Emotions</span>
                  <div className="actions-row" style={{ gap: '0.4rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                    {emotions.map((emo) => (
                      <span key={emo} className="badge badge-info">
                        {emo}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {trade.notes && (
                <div>
                  <span className="ticket-spec-label">Notes</span>
                  <p className="playbook-rule-text" style={{ margin: '0.25rem 0 0' }}>
                    {trade.notes}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Full-Screen Zoomable Replay Screenshots */}
          {shots.length > 0 && (
            <div style={{ marginTop: '1rem' }}>
              <span className="ticket-section-label">
                TradingView Replay Screenshots ({shots.length})
              </span>
              <div className="bt-shot-preview-grid" style={{ marginTop: '0.45rem' }}>
                {shots.map((shot) => {
                  const src = `/api/backtests/${session.id}/trades/${trade.id}/screenshots/${shot.id}/file`;
                  return (
                    <button
                      key={shot.id}
                      type="button"
                      className="bt-shot-thumb-card"
                      style={{ cursor: 'zoom-in', padding: 0 }}
                      onClick={() => setZoomShot(src)}
                    >
                      <AuthenticatedImage
                        src={src}
                        alt="Replay chart"
                        className="bt-shot-thumb-img"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>

      {zoomShot && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen screenshot lightbox"
          onClick={() => setZoomShot(null)}
        >
          <div className="modal-panel bt-lightbox-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>
                {trade.symbol} · {trade.tradeDate}
              </strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setZoomShot(null)}
              >
                Close
              </button>
            </div>
            <AuthenticatedImage
              src={zoomShot}
              alt={`${trade.symbol} fullscreen replay screenshot`}
              className="bt-lightbox-img"
            />
          </div>
        </div>
      )}
    </>
  );
}
