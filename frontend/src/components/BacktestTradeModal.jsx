import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  Pencil,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import AuthenticatedImage from './AuthenticatedImage.jsx';
import SymbolIcon from './SymbolIcon.jsx';
import SymbolPicker from './SymbolPicker.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

export const BACKTEST_SESSIONS_LIST = [
  { value: 'NY_AM', label: 'NY AM' },
  { value: 'NY_PM', label: 'NY PM' },
  { value: 'LONDON', label: 'London' },
  { value: 'ASIA', label: 'Asia' },
  { value: 'NO_SESSION', label: 'No session' },
];

export const BACKTEST_SESSION_LABELS = {
  NY_AM: 'NY AM',
  NY_PM: 'NY PM',
  LONDON: 'London',
  ASIA: 'Asia',
  ASIAN: 'Asia',
  NEW_YORK: 'NY AM',
  OVERLAP: 'Overlap',
  NO_SESSION: 'No session',
};

const STEPS = [
  { num: 1, label: 'Trade Details' },
  { num: 2, label: 'Psychology' },
  { num: 3, label: 'Screenshots' },
  { num: 4, label: 'Review' },
];

const OUTCOMES = [
  { value: 'WIN', label: 'Win', tone: 'profit', Icon: TrendingUp },
  { value: 'BREAK_EVEN', label: 'BE', tone: 'neutral', Icon: Scale },
  { value: 'LOSS', label: 'Loss', tone: 'loss', Icon: TrendingDown },
  { value: 'MISSED', label: 'Missed trade', tone: 'muted', Icon: Eye },
];

const GRADES = ['F', 'D', 'C', 'B', 'A', 'S'];
const EMOTIONS = [
  'Calm',
  'Confident',
  'Focused',
  'Patient',
  'Anxious',
  'FOMO',
  'Greedy',
  'Revenge',
  'Hesitant',
  'Frustrated',
];

export default function BacktestTradeModal({
  session,
  trade = null,
  strategies = [],
  currency = 'USD',
  onClose,
  onSave,
  onDeleteScreenshot,
}) {
  const isEditing = Boolean(trade);
  const riskUnit =
    (Number(session?.startingBalance || 10000) * Number(session?.riskPerTradePercent || 1)) / 100;
  const todayStr = new Date().toISOString().slice(0, 10);

  const [step, setStep] = useState(1);

  const [tradeDate, setTradeDate] = useState(trade?.tradeDate || todayStr);
  const [symbol, setSymbol] = useState(trade?.symbol || session?.symbol || 'EURUSD');
  const [position, setPosition] = useState(trade?.position || 'BUY');
  const [outcome, setOutcome] = useState(trade?.outcome || 'WIN');
  const [rInput, setRInput] = useState(() =>
    trade
      ? String(
          trade.outcome === 'LOSS'
            ? Math.abs(Number(trade.rMultiple ?? 1))
            : Number(trade.rMultiple ?? 0)
        )
      : '2'
  );
  const [simPnlInput, setSimPnlInput] = useState(() => {
    if (trade) return String(Number(trade.simulatedPnl ?? 0));
    return String(Math.round(riskUnit * 2 * 100) / 100);
  });
  const [strategyId, setStrategyId] = useState(trade?.strategyId || session?.strategyId || '');
  const [tradingSession, setTradingSession] = useState(trade?.tradingSession || 'NY_AM');

  const [tradeGrade, setTradeGrade] = useState(trade?.tradeGrade || 'A');
  const [entryConfidence, setEntryConfidence] = useState(
    trade?.entryConfidence !== null && trade?.entryConfidence !== undefined
      ? String(trade.entryConfidence)
      : '75'
  );
  const [emotions, setEmotions] = useState(Array.isArray(trade?.emotions) ? trade.emotions : []);
  const [brokeRule, setBrokeRule] = useState(
    trade?.followedRules !== undefined ? !Boolean(trade.followedRules) : false
  );
  const [notes, setNotes] = useState(trade?.notes || '');

  const [queuedFiles, setQueuedFiles] = useState([]);
  const [existingScreenshots, setExistingScreenshots] = useState(trade?.screenshots || []);
  const [dragActive, setDragActive] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      for (const item of queuedFiles) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [queuedFiles]);

  const normalizedR = (() => {
    if (outcome === 'MISSED') return 0;
    const raw = Number(rInput) || 0;
    if (outcome === 'WIN') return Math.abs(raw);
    if (outcome === 'LOSS') return -Math.abs(raw);
    return raw;
  })();

  const normalizedPnl = (() => {
    if (outcome === 'MISSED') return 0;
    const raw = Number(simPnlInput) || 0;
    if (outcome === 'WIN') return Math.abs(raw);
    if (outcome === 'LOSS') return -Math.abs(raw);
    return raw;
  })();

  const matchedStrategy = strategies.find((s) => s.id === strategyId) || null;

  function syncPnlFromR(nextOutcome, nextRStr) {
    if (nextOutcome === 'MISSED') {
      setRInput('0');
      setSimPnlInput('0');
      return;
    }
    const rawR = Number(nextRStr) || 0;
    const signedR =
      nextOutcome === 'WIN'
        ? Math.abs(rawR)
        : nextOutcome === 'LOSS'
          ? -Math.abs(rawR)
          : rawR;
    setSimPnlInput(String(Math.round(riskUnit * signedR * 100) / 100));
  }

  function handleOutcomeSelect(nextOutcome) {
    setOutcome(nextOutcome);
    if (nextOutcome === 'MISSED' || nextOutcome === 'BREAK_EVEN') {
      setRInput('0');
      setSimPnlInput('0');
    } else if (nextOutcome === 'LOSS') {
      const nextR = Number(rInput) === 0 ? '1' : String(Math.abs(Number(rInput)));
      setRInput(nextR);
      syncPnlFromR('LOSS', nextR);
    } else if (nextOutcome === 'WIN') {
      const nextR = Number(rInput) === 0 ? '2' : String(Math.abs(Number(rInput)));
      setRInput(nextR);
      syncPnlFromR('WIN', nextR);
    }
  }

  function handleRChange(val) {
    setRInput(val);
    syncPnlFromR(outcome, val);
  }

  function toggleEmotion(emotion) {
    setEmotions((prev) =>
      prev.includes(emotion) ? prev.filter((e) => e !== emotion) : [...prev, emotion]
    );
  }

  function appendFiles(fileList) {
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const incoming = [];
    for (const file of Array.from(fileList || [])) {
      if (!allowed.has(file.type)) {
        setError('Only PNG, JPEG, or WebP screenshots are allowed.');
        continue;
      }
      incoming.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    if (incoming.length > 0) {
      setError('');
      setQueuedFiles((prev) => [...prev, ...incoming]);
    }
  }

  function removeQueued(id) {
    setQueuedFiles((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  }

  async function handleRemoveExistingShot(shotId) {
    if (!onDeleteScreenshot || !trade?.id) return;
    try {
      await onDeleteScreenshot(trade.id, shotId);
      setExistingScreenshots((prev) => prev.filter((s) => s.id !== shotId));
    } catch (err) {
      setError(err?.message || 'Unable to delete screenshot.');
    }
  }

  function validateStep1() {
    if (!tradeDate) {
      setError('Trade date is required.');
      return false;
    }
    if (!symbol.trim()) {
      setError('Symbol is required.');
      return false;
    }
    setError('');
    return true;
  }

  function handleNext(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (step === 1 && !validateStep1()) return;
    setError('');
    setStep((prev) => Math.min(4, prev + 1));
  }

  function handlePrev(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError('');
    setStep((prev) => Math.max(1, prev - 1));
  }

  async function handleFinalSave(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (step !== 4) return;
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = {
        tradeDate,
        symbol: symbol.trim().toUpperCase(),
        position,
        outcome,
        rMultiple: normalizedR,
        simulatedPnl: normalizedPnl,
        strategyId: strategyId || null,
        tradingSession,
        tradeGrade,
        entryConfidence: entryConfidence === '' ? null : Number(entryConfidence),
        emotions,
        followedRules: !brokeRule,
        notes: notes.trim(),
      };

      await onSave(
        payload,
        queuedFiles.map((item) => item.file)
      );
    } catch (err) {
      setError(err?.message || 'Unable to save backtest trade.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Backtest Trade' : 'Log Backtest Trade'}
      onClick={onClose}
    >
      <div className="modal-panel wizard-modal bt-trade-modal" onClick={(e) => e.stopPropagation()}>
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">
              {isEditing ? 'Edit Backtest Trade' : 'Log Backtest Trade'}
            </h2>
            <p className="wizard-subtitle">
              Step {step} of {STEPS.length} · {STEPS[step - 1].label} · 1R ={' '}
              {formatCurrencyAmount(riskUnit, currency)}
            </p>
          </div>
          <button
            type="button"
            className="wizard-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <div className="wizard-stepper" aria-label="Backtest trade wizard steps">
          {STEPS.map((st, idx) => {
            const isActive = step === st.num;
            const isDone = step > st.num;
            return (
              <div key={st.num} className="wizard-step-item">
                <button
                  type="button"
                  className={`wizard-step-btn ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                  onClick={() => {
                    if (st.num === 1 || validateStep1()) {
                      setError('');
                      setStep(st.num);
                    }
                  }}
                >
                  <span className="wizard-step-circle">
                    {isDone ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : st.num}
                  </span>
                  <span className="wizard-step-label">{st.label}</span>
                </button>
                {idx < STEPS.length - 1 && (
                  <span className={`wizard-step-line ${isDone ? 'done' : ''}`} aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        <div className="wizard-body">
          {step === 1 && (
            <div className="form-stack">
              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="btt-date">
                    DATE *
                  </label>
                  <input
                    id="btt-date"
                    type="date"
                    className="input wizard-input"
                    value={tradeDate}
                    onChange={(e) => setTradeDate(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="wizard-section-label" htmlFor="btt-symbol">
                    SYMBOL *
                  </label>
                  <SymbolPicker
                    id="btt-symbol"
                    mode="single"
                    value={symbol}
                    onChange={setSymbol}
                    placeholder="Select symbol..."
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label">DIRECTION</label>
                  <div className="bt-segment-2">
                    <button
                      type="button"
                      className={`bt-seg-btn ${position === 'BUY' ? 'active long' : ''}`}
                      onClick={() => setPosition('BUY')}
                    >
                      ▲ Long
                    </button>
                    <button
                      type="button"
                      className={`bt-seg-btn ${position === 'SELL' ? 'active short' : ''}`}
                      onClick={() => setPosition('SELL')}
                    >
                      ▼ Short
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label className="wizard-section-label">OUTCOME</label>
                  <div className="bt-outcome-pills">
                    {OUTCOMES.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        className={`bt-outcome-pill ${o.tone}${outcome === o.value ? ' active' : ''}`}
                        onClick={() => handleOutcomeSelect(o.value)}
                      >
                        <span className="inline-flex-icon">
                          <o.Icon size={13} aria-hidden="true" />
                          <span>{o.label}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {outcome === 'MISSED' ? (
                <div className="playbook-builder-box">
                  <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>
                    <span className="inline-flex-icon">
                      <Eye size={14} aria-hidden="true" />
                      <span>
                        Missed trades are recorded in your study log with <strong>0R / $0.00</strong>{' '}
                        impact on simulated balance, win rate, and expectancy.
                      </span>
                    </span>
                  </p>
                </div>
              ) : (
                <div className="form-grid-2">
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="btt-rr">
                      RR (R MULTIPLE)
                    </label>
                    <input
                      id="btt-rr"
                      type="number"
                      step="0.1"
                      className="input wizard-input"
                      value={rInput}
                      onChange={(e) => handleRChange(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label className="wizard-section-label" htmlFor="btt-sim-pnl">
                      {outcome === 'BREAK_EVEN'
                        ? `BE DRIFT AMOUNT (${currency})`
                        : `SIMULATED AMOUNT (${currency})`}
                    </label>
                    <input
                      id="btt-sim-pnl"
                      type="number"
                      step="0.01"
                      className="input wizard-input"
                      value={simPnlInput}
                      onChange={(e) => setSimPnlInput(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="btt-strategy">
                    STRATEGY
                  </label>
                  <select
                    id="btt-strategy"
                    className="select wizard-input"
                    value={strategyId}
                    onChange={(e) => setStrategyId(e.target.value)}
                  >
                    <option value="">Custom / Unlinked</option>
                    {strategies.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="wizard-section-label">SESSION</label>
                  <div className="wizard-pill-group">
                    {BACKTEST_SESSIONS_LIST.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        className={`wizard-pill ${tradingSession === s.value ? 'active' : ''}`}
                        onClick={() => setTradingSession(s.value)}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="form-stack">
              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label">TRADE GRADE (F → S)</label>
                  <div className="wizard-pill-group">
                    {GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`wizard-pill ${tradeGrade === g ? 'active' : ''}`}
                        onClick={() => setTradeGrade(g)}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="wizard-section-label" htmlFor="btt-confidence">
                    CONFIDENCE ({entryConfidence}/100)
                  </label>
                  <input
                    id="btt-confidence"
                    type="range"
                    min="0"
                    max="100"
                    value={entryConfidence}
                    onChange={(e) => setEntryConfidence(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label">HOW DID YOU FEEL?</label>
                <div className="wizard-pill-group">
                  {EMOTIONS.map((emo) => {
                    const active = emotions.includes(emo);
                    return (
                      <button
                        key={emo}
                        type="button"
                        className={`wizard-pill ${active ? 'active' : ''}`}
                        onClick={() => toggleEmotion(emo)}
                      >
                        {emo}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label">RULE DISCIPLINE</label>
                <button
                  type="button"
                  className={`bt-rule-toggle${brokeRule ? ' broken' : ' followed'}`}
                  onClick={() => setBrokeRule((prev) => !prev)}
                >
                  {brokeRule ? (
                    <span className="inline-flex-icon">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>I broke a rule (Click if rules were followed)</span>
                    </span>
                  ) : (
                    <span className="inline-flex-icon">
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>Followed playbook rules (Click to flag rule break)</span>
                    </span>
                  )}
                </button>
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="btt-notes">
                  NOTES &amp; EXECUTION REVIEW
                </label>
                <textarea
                  id="btt-notes"
                  className="textarea wizard-input"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="HTF narrative, confirmation candle, exit management notes..."
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="form-stack">
              <div
                className={`bt-dropzone${dragActive ? ' active' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  appendFiles(e.dataTransfer.files);
                }}
              >
                <input
                  id="btt-files"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => appendFiles(e.target.files)}
                />
                <label htmlFor="btt-files" className="bt-dropzone-label">
                  <span className="inline-flex-icon">
                    <Camera size={15} aria-hidden="true" />
                    <span>Drop TradingView replay screenshots here or click to browse</span>
                  </span>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    Unlimited PNG, JPEG, WebP uploads supported
                  </span>
                </label>
              </div>

              {(existingScreenshots.length > 0 || queuedFiles.length > 0) && (
                <div className="bt-shot-preview-grid">
                  {existingScreenshots.map((shot) => (
                    <div key={shot.id} className="bt-shot-thumb-card">
                      <AuthenticatedImage
                        src={`/api/backtests/${session.id}/trades/${trade.id}/screenshots/${shot.id}/file`}
                        alt="Replay screenshot"
                        className="bt-shot-thumb-img"
                      />
                      <button
                        type="button"
                        className="bt-shot-remove-btn"
                        aria-label="Delete screenshot"
                        onClick={() => handleRemoveExistingShot(shot.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  {queuedFiles.map((item) => (
                    <div key={item.id} className="bt-shot-thumb-card">
                      <img
                        src={item.previewUrl}
                        alt="Queued screenshot preview"
                        className="bt-shot-thumb-img"
                      />
                      <button
                        type="button"
                        className="bt-shot-remove-btn"
                        aria-label="Remove queued screenshot"
                        onClick={() => removeQueued(item.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="form-stack">
              <div className="playbook-review-card">
                <div className="playbook-review-top">
                  <div className="actions-row" style={{ gap: '0.6rem' }}>
                    <SymbolIcon symbol={symbol} size={32} />
                    <div>
                      <strong>
                        {symbol} · {position === 'BUY' ? 'LONG' : 'SHORT'} · {tradeDate}
                      </strong>
                      <p className="muted" style={{ fontSize: '0.8rem', margin: '0.1rem 0 0' }}>
                        {BACKTEST_SESSION_LABELS[tradingSession] || tradingSession}
                        {matchedStrategy ? ` · ${matchedStrategy.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setStep(1)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>

                <div className="bt-review-metrics">
                  <div className="playbook-rule-box">
                    <span className="ticket-spec-label">Outcome &amp; RR</span>
                    <strong>
                      {outcome} ({normalizedR > 0 ? `+${normalizedR}R` : `${normalizedR}R`})
                    </strong>
                  </div>
                  <div className="playbook-rule-box">
                    <span className="ticket-spec-label">Simulated P&amp;L</span>
                    <strong
                      className={
                        normalizedPnl > 0 ? 'text-profit' : normalizedPnl < 0 ? 'text-loss' : ''
                      }
                    >
                      {formatCurrencyAmount(normalizedPnl, currency, {
                        signed: normalizedPnl !== 0,
                      })}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="playbook-review-card">
                <div className="playbook-review-top">
                  <span className="ticket-section-label" style={{ marginBottom: 0 }}>
                    Psychology &amp; Discipline
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setStep(2)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>
                  Grade <strong>{tradeGrade}</strong> · Confidence{' '}
                  <strong>{entryConfidence}/100</strong> ·{' '}
                  <strong>
                    {brokeRule ? (
                      <span className="inline-flex-icon">
                        <AlertTriangle size={13} aria-hidden="true" />
                        <span>Broke a rule</span>
                      </span>
                    ) : (
                      <span className="inline-flex-icon">
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Followed rules</span>
                      </span>
                    )}
                  </strong>
                </p>
                {emotions.length > 0 && (
                  <div className="actions-row" style={{ gap: '0.35rem', flexWrap: 'wrap' }}>
                    {emotions.map((e) => (
                      <span key={e} className="badge badge-info">
                        {e}
                      </span>
                    ))}
                  </div>
                )}
                {notes.trim() && (
                  <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                    {notes.trim()}
                  </p>
                )}
              </div>

              <div className="playbook-review-card">
                <div className="playbook-review-top">
                  <span className="ticket-section-label" style={{ marginBottom: 0 }}>
                    Replay Screenshots ({existingScreenshots.length + queuedFiles.length})
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setStep(3)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-error" role="alert" style={{ marginTop: '0.9rem' }}>
              {error}
            </div>
          )}

          <div className="wizard-footer" style={{ marginTop: '1.15rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={step === 1 ? onClose : handlePrev}
            >
              {step === 1 ? 'Cancel' : '← Prev'}
            </button>

            {step < 4 ? (
              <button type="button" className="btn btn-primary" onClick={handleNext}>
                Next →
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={handleFinalSave}
              >
                {saving
                  ? 'Saving...'
                  : isEditing
                    ? 'Update Backtest Trade'
                    : 'Save Backtest Trade'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
