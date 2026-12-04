import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Pencil,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import AuthenticatedImage from './AuthenticatedImage.jsx';
import BrandLogo from './BrandLogo.jsx';
import SymbolIcon from './SymbolIcon.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

const SESSION_BADGE_MAP = {
  NY_AM: 'NY AM',
  NY_PM: 'NY PM',
  NEW_YORK: 'New York',
  LONDON: 'London',
  ASIA: 'Asia',
  ASIAN: 'Asia',
  OVERLAP: 'Overlap',
  NO_SESSION: 'No session',
};

function getAccountBrandName(account, fallbackName = '') {
  if (account) {
    return (
      account.brokerOrFirmName ||
      (account.accountType === 'LIVE' || account.accountType === 'DEMO'
        ? 'LIVE_ACCOUNT'
        : 'PROP_ACCOUNT')
    );
  }
  return fallbackName || 'PROP_ACCOUNT';
}

function formatTicketPnl(trade) {
  const currency = trade.currency || trade.accountCurrency || 'USD';
  if (trade.outcome === 'MISSED') {
    return { text: formatCurrencyAmount(0, currency), tone: 'muted' };
  }
  if (trade.netResult === null || trade.netResult === undefined || trade.netResult === '') {
    return {
      text: trade.status === 'OPEN' ? 'Pending' : formatCurrencyAmount(0, currency),
      tone: 'muted',
    };
  }
  const num = Number(trade.netResult);
  if (!Number.isFinite(num) || num === 0) {
    return { text: formatCurrencyAmount(0, currency), tone: 'muted' };
  }
  const absFormatted = formatCurrencyAmount(Math.abs(num), currency);
  return num > 0
    ? { text: `+${absFormatted}`, tone: 'pos' }
    : { text: `-${absFormatted}`, tone: 'neg' };
}

function formatTicketR(rMultiple) {
  if (rMultiple === null || rMultiple === undefined || rMultiple === '') {
    return { text: '0R', tone: 'muted' };
  }
  const num = Number(rMultiple);
  if (!Number.isFinite(num) || num === 0) {
    return { text: '0R', tone: 'muted' };
  }
  return num > 0
    ? { text: `+${num.toFixed(1)}R`, tone: 'pos' }
    : { text: `-${Math.abs(num).toFixed(1)}R`, tone: 'neg' };
}

function formatTicketDateTime(trade) {
  const datePart = String(trade.tradeDate || '').slice(0, 10);
  const rawTime = trade.openedAt || trade.closedAt || trade.createdAt;
  if (!rawTime) return datePart;
  const dt = new Date(rawTime);
  if (Number.isNaN(dt.getTime())) return datePart;
  const timeStr = dt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart} · ${timeStr}`;
}

export default function TradeDetailModal({
  trade,
  account = null,
  onClose,
  onEdit,
  onDelete,
  onPrev = null,
  onNext = null,
  hasPrev = false,
  hasNext = false,
}) {
  const [zoomShot, setZoomShot] = useState(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (zoomShot) {
          setZoomShot(null);
        } else {
          onClose();
        }
        return;
      }
      if (!zoomShot && e.key === 'ArrowUp' && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (!zoomShot && e.key === 'ArrowDown' && hasNext && onNext) {
        e.preventDefault();
        onNext();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [zoomShot, onClose, hasPrev, hasNext, onPrev, onNext]);

  const pnlInfo = formatTicketPnl(trade);
  const rInfo = formatTicketR(trade.rMultiple);

  const upperPos = String(trade.position || '').toUpperCase();
  const isLong = upperPos === 'BUY' || upperPos === 'LONG';
  const directionLabel = isLong ? 'LONG' : 'SHORT';

  const outcomeTagClass =
    trade.outcome === 'WIN' || pnlInfo.tone === 'pos'
      ? 'tag-profit'
      : trade.outcome === 'LOSS' || pnlInfo.tone === 'neg'
        ? 'tag-loss'
        : trade.outcome === 'BREAK_EVEN'
          ? 'tag-caution'
          : '';

  const outcomeDisplay =
    trade.outcome === 'BREAK_EVEN'
      ? 'BE'
      : trade.outcome === 'PENDING'
        ? 'OPEN'
        : trade.outcome || 'CLOSED';

  const sessionDisplay = SESSION_BADGE_MAP[trade.tradingSession] || '—';

  const planCompliance = trade.psychology?.planCompliance;
  const disciplineInfo =
    planCompliance === true
      ? { label: 'Followed Plan', tone: 'tone-pos', Icon: CheckCircle2 }
      : planCompliance === false
        ? { label: 'Broke a Rule', tone: 'tone-neg', Icon: XCircle }
        : { label: 'Standard', tone: 'muted', Icon: null };

  const emotionChips = useMemo(() => {
    const raw = [
      ...(trade.psychology?.emotionsBefore || []),
      ...(trade.psychology?.emotionsDuring || []),
      ...(trade.psychology?.emotionsAfter || []),
    ];
    return [...new Set(raw.map((e) => String(e || '').trim()).filter(Boolean))];
  }, [trade.psychology]);

  const mistakeChips = useMemo(() => {
    const raw = trade.psychology?.mistakes || [];
    return [...new Set(raw.map((m) => String(m || '').trim()).filter(Boolean))];
  }, [trade.psychology]);

  const technicalItems = useMemo(() => {
    const items = [];
    if (trade.entryPrice !== null && trade.entryPrice !== undefined && trade.entryPrice !== '') {
      items.push({ label: 'Entry', value: trade.entryPrice });
    }
    if (trade.exitPrice !== null && trade.exitPrice !== undefined && trade.exitPrice !== '') {
      items.push({ label: 'Exit', value: trade.exitPrice });
    }
    if (trade.lotSize !== null && trade.lotSize !== undefined && trade.lotSize !== '') {
      items.push({ label: 'Size', value: trade.lotSize });
    }
    if (trade.stopLoss !== null && trade.stopLoss !== undefined && trade.stopLoss !== '') {
      items.push({ label: 'Stop Loss', value: trade.stopLoss });
    }
    if (trade.takeProfit !== null && trade.takeProfit !== undefined && trade.takeProfit !== '') {
      items.push({ label: 'Take Profit', value: trade.takeProfit });
    }
    return items;
  }, [trade]);

  const noteBlocks = useMemo(() => {
    const list = [];
    if (trade.notes && String(trade.notes).trim()) {
      list.push(String(trade.notes).trim());
    }
    if (
      trade.psychology?.lessonsLearned &&
      String(trade.psychology.lessonsLearned).trim() &&
      String(trade.psychology.lessonsLearned).trim() !== String(trade.notes || '').trim()
    ) {
      list.push(`Lessons: ${String(trade.psychology.lessonsLearned).trim()}`);
    }
    if (
      trade.psychology?.notes &&
      String(trade.psychology.notes).trim() &&
      String(trade.psychology.notes).trim() !== String(trade.notes || '').trim()
    ) {
      list.push(String(trade.psychology.notes).trim());
    }
    return list;
  }, [trade]);

  const screenshots = Array.isArray(trade.screenshots) ? trade.screenshots : [];

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Trade Inspector ${trade.pair}`}
      onClick={onClose}
    >
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <SymbolIcon symbol={trade.pair} size={22} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong className="mono-num" style={{ fontSize: '0.95rem' }}>
                  {String(trade.pair || '').toUpperCase()}
                </strong>
                <span className={`tag ${isLong ? 'tag-profit' : 'tag-loss'}`}>
                  {directionLabel}
                </span>
                <span className={`tag ${outcomeTagClass}`}>{outcomeDisplay}</span>
                {trade.tradeGrade && <span className="tag">Grade {trade.tradeGrade}</span>}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.74rem',
                  color: 'var(--text-secondary)',
                  marginTop: 2,
                }}
              >
                <BrandLogo name={getAccountBrandName(account, trade.accountName)} size={14} />
                <span>{trade.accountName || account?.accountName || 'Trading Account'}</span>
                <span>·</span>
                <span className="mono-num">{formatTicketDateTime(trade)}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {(onPrev || onNext) && (
              <>
                <button
                  type="button"
                  className="desk-icon-btn"
                  onClick={onPrev}
                  disabled={!hasPrev}
                  title="Previous trade (↑)"
                  aria-label="Previous trade"
                >
                  <ChevronUp size={15} />
                </button>
                <button
                  type="button"
                  className="desk-icon-btn"
                  onClick={onNext}
                  disabled={!hasNext}
                  title="Next trade (↓)"
                  aria-label="Next trade"
                >
                  <ChevronDown size={15} />
                </button>
              </>
            )}
            <button
              type="button"
              className="desk-icon-btn"
              onClick={onClose}
              aria-label="Close trade inspector"
            >
              <X size={15} />
            </button>
          </div>
        </header>

        <div className="drawer-body">
          {/* P&L Hero Summary */}
          <div className="inspector-hero">
            <div>
              <div className="label-kicker">Net Result</div>
              <div
                className={`mono-num ${
                  pnlInfo.tone === 'pos'
                    ? 'tone-pos'
                    : pnlInfo.tone === 'neg'
                      ? 'tone-neg'
                      : ''
                }`}
                style={{ fontSize: '1.55rem', fontWeight: 700, marginTop: 2 }}
              >
                {pnlInfo.text}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="label-kicker">R-Multiple</div>
              <div
                className={`mono-num ${
                  rInfo.tone === 'pos'
                    ? 'tone-pos'
                    : rInfo.tone === 'neg'
                      ? 'tone-neg'
                      : 'muted'
                }`}
                style={{ fontSize: '1.1rem', fontWeight: 600, marginTop: 4 }}
              >
                {rInfo.text}
              </div>
            </div>
          </div>

          {/* Core Specs Grid */}
          <div className="inspector-kv-grid" aria-label="Execution specifications">
            <div className="inspector-kv-cell">
              <span className="inspector-kv-label">Model / Strategy</span>
              <span className={`inspector-kv-val ${!trade.strategyName ? 'muted' : ''}`}>
                {trade.strategyName || 'No model'}
              </span>
            </div>
            <div className="inspector-kv-cell">
              <span className="inspector-kv-label">Session</span>
              <span className="inspector-kv-val">{sessionDisplay}</span>
            </div>
            <div className="inspector-kv-cell">
              <span className="inspector-kv-label">Discipline</span>
              <span className={`inspector-kv-val ${disciplineInfo.tone}`}>
                {disciplineInfo.Icon ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <disciplineInfo.Icon size={13} />
                    <span>{disciplineInfo.label}</span>
                  </span>
                ) : (
                  disciplineInfo.label
                )}
              </span>
            </div>
            <div className="inspector-kv-cell">
              <span className="inspector-kv-label">Confidence</span>
              <span className="inspector-kv-val mono-num">
                {trade.psychology?.entryConfidence !== null &&
                trade.psychology?.entryConfidence !== undefined
                  ? `${trade.psychology.entryConfidence}/100`
                  : '—'}
              </span>
            </div>
          </div>

          {/* Price & Sizing Details */}
          {technicalItems.length > 0 && (
            <div>
              <div className="label-kicker" style={{ marginBottom: 8 }}>
                Execution Parameters
              </div>
              <div className="inspector-kv-grid">
                {technicalItems.map((item) => (
                  <div key={item.label} className="inspector-kv-cell">
                    <span className="inspector-kv-label">{item.label}</span>
                    <span className="inspector-kv-val mono-num">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Psychology & Notes */}
          <div>
            <div className="label-kicker" style={{ marginBottom: 8 }}>
              Psychology &amp; Review Notes
            </div>

            {(emotionChips.length > 0 || mistakeChips.length > 0) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {emotionChips.map((emo) => (
                  <span key={emo} className="tag tag-info">
                    {emo}
                  </span>
                ))}
                {mistakeChips.map((m) => (
                  <span key={m} className="tag tag-loss">
                    <AlertTriangle size={11} />
                    <span>{m}</span>
                  </span>
                ))}
              </div>
            )}

            <div
              style={{
                padding: '12px 14px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82rem',
                lineHeight: 1.55,
              }}
            >
              {noteBlocks.length > 0 ? (
                noteBlocks.map((block, idx) => (
                  <p key={idx} style={{ marginBottom: idx < noteBlocks.length - 1 ? 8 : 0 }}>
                    {block}
                  </p>
                ))
              ) : (
                <span className="muted">No written notes recorded for this trade.</span>
              )}
            </div>
          </div>

          {/* Chart Screenshots */}
          {screenshots.length > 0 && (
            <div>
              <div className="label-kicker" style={{ marginBottom: 8 }}>
                Chart Screenshots ({screenshots.length})
              </div>
              <div className="ticket-shots-grid">
                {screenshots.map((shot) => (
                  <button
                    key={shot.id}
                    type="button"
                    className="ticket-shot-card"
                    onClick={() => setZoomShot(shot)}
                    title="Inspect full-screen"
                  >
                    <div className="ticket-shot-frame">
                      <AuthenticatedImage
                        src={`/api/screenshots/${shot.id}/file`}
                        alt={shot.caption || shot.category || 'Trade screenshot'}
                        className="ticket-shot-img"
                      />
                      <span className="ticket-shot-badge">
                        {String(shot.category || 'CHART').replace(/_/g, ' ')}
                      </span>
                      <span className="ticket-shot-zoom" aria-hidden="true">
                        <Maximize2 size={14} />
                      </span>
                    </div>
                    {shot.caption && <div className="ticket-shot-caption">{shot.caption}</div>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <footer className="drawer-foot">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => onDelete(trade)}
          >
            <Trash2 size={14} />
            <span>Delete</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onEdit(trade)}
          >
            <Pencil size={14} />
            <span>Edit Trade</span>
          </button>
        </footer>
      </aside>

      {zoomShot && (
        <div
          className="ticket-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot lightbox preview"
          onClick={(e) => {
            e.stopPropagation();
            setZoomShot(null);
          }}
        >
          <button
            type="button"
            className="ticket-lightbox-close"
            onClick={(e) => {
              e.stopPropagation();
              setZoomShot(null);
            }}
            aria-label="Close fullscreen preview"
          >
            ×
          </button>
          <div className="ticket-lightbox-body" onClick={(e) => e.stopPropagation()}>
            <AuthenticatedImage
              src={`/api/screenshots/${zoomShot.id}/file`}
              alt={zoomShot.caption || zoomShot.category || 'Fullscreen screenshot'}
              className="ticket-lightbox-img"
            />
            {(zoomShot.caption || zoomShot.category) && (
              <div className="ticket-lightbox-caption">
                <span>{String(zoomShot.category || '').replace(/_/g, ' ')}</span>
                {zoomShot.caption && <span> · {zoomShot.caption}</span>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
