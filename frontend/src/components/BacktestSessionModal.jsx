import { useEffect, useState } from 'react';
import { FlaskConical, TrendingUp } from 'lucide-react';
import SymbolPicker from './SymbolPicker.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1H', '4H', '1D'];

export default function BacktestSessionModal({
  session = null,
  strategies = [],
  currency = 'USD',
  onClose,
  onSave,
}) {
  const isEditing = Boolean(session);
  const seed = session || {};
  const todayStr = new Date().toISOString().slice(0, 10);

  const [strategyScope, setStrategyScope] = useState(
    seed.strategyScope || (seed.strategyId ? 'LIVE_PROP' : 'BACKTEST_ONLY')
  );
  const [strategyId, setStrategyId] = useState(seed.strategyId || '');
  const [customStrategyName, setCustomStrategyName] = useState(
    seed.customStrategyName || ''
  );

  const [name, setName] = useState(seed.name || '');
  const [symbol, setSymbol] = useState(seed.symbol || 'EURUSD');
  const [timeframe, setTimeframe] = useState(seed.timeframe || '15m');
  const [dateFrom, setDateFrom] = useState(seed.dateFrom || '');
  const [dateTo, setDateTo] = useState(seed.dateTo || todayStr);
  const [startingBalance, setStartingBalance] = useState(
    seed.startingBalance !== undefined ? String(seed.startingBalance) : '10000'
  );
  const [riskPerTradePercent, setRiskPerTradePercent] = useState(
    seed.riskPerTradePercent !== undefined ? String(seed.riskPerTradePercent) : '1'
  );
  const [status, setStatus] = useState(seed.status || 'IN_PROGRESS');
  const [notes, setNotes] = useState(seed.notes || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const riskUnitDollars =
    (Number(startingBalance) || 0) * ((Number(riskPerTradePercent) || 0) / 100);

  function handleSelectStrategyId(nextId) {
    setStrategyId(nextId);
    if (!isEditing && nextId) {
      const matched = strategies.find((s) => s.id === nextId);
      if (matched?.applicablePairs?.length > 0) {
        setSymbol(matched.applicablePairs[0]);
      }
    }
  }

  async function handleSubmit(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (strategyScope === 'LIVE_PROP' && !strategyId) {
      setError('Please select a strategy from your Strategies menu (or switch to Backtest-Only).');
      return;
    }
    if (strategyScope === 'BACKTEST_ONLY' && !customStrategyName.trim()) {
      setError('Please enter an Experimental Strategy Name for this Backtest-Only study.');
      return;
    }
    if (!name.trim()) {
      setError('Session name is required.');
      return;
    }
    if (!symbol.trim()) {
      setError('Symbol is required.');
      return;
    }
    if (dateFrom && dateTo && dateTo < dateFrom) {
      setError('Test Period End Date cannot be earlier than Start Date.');
      return;
    }
    const bal = Number(startingBalance);
    const risk = Number(riskPerTradePercent);
    if (!Number.isFinite(bal) || bal <= 0) {
      setError('Starting balance must be greater than 0.');
      return;
    }
    if (!Number.isFinite(risk) || risk <= 0 || risk > 100) {
      setError('Risk per trade must be between 0.01% and 100%.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await onSave({
        name: name.trim(),
        strategyScope,
        strategyId: strategyScope === 'LIVE_PROP' ? strategyId : null,
        customStrategyName:
          strategyScope === 'BACKTEST_ONLY' ? customStrategyName.trim() : null,
        symbol: symbol.trim().toUpperCase(),
        timeframe,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        startingBalance: bal,
        riskPerTradePercent: risk,
        status,
        notes: notes.trim(),
      });
    } catch (err) {
      setError(err?.message || 'Unable to save backtest session.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? `Edit ${session.name}` : 'Create Backtest Session'}
      onClick={onClose}
    >
      <div
        className="modal-panel wizard-modal playbook-wizard"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">
              {isEditing ? `Edit Session — ${session.name}` : 'Create Backtest Session'}
            </h2>
            <p className="wizard-subtitle">
              Keep R&amp;D experiments isolated or benchmark a strategy directly from your Strategies menu.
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

        <div className="wizard-body">
          <div className="form-stack">
            {/* Strategy Scope Two-Card Selector */}
            <div className="field">
              <label className="wizard-section-label">STRATEGY TYPE *</label>
              <div className="bt-scope-selector-2">
                <button
                  type="button"
                  className={`bt-scope-card${strategyScope === 'LIVE_PROP' ? ' active live' : ''}`}
                  onClick={() => setStrategyScope('LIVE_PROP')}
                >
                  <strong>
                    <span className="inline-flex-icon">
                      <TrendingUp size={14} aria-hidden="true" />
                      <span>Live / Prop Strategy</span>
                    </span>
                  </strong>
                  <span>Test a strategy from your Strategies menu</span>
                </button>

                <button
                  type="button"
                  className={`bt-scope-card${strategyScope === 'BACKTEST_ONLY' ? ' active experimental' : ''}`}
                  onClick={() => setStrategyScope('BACKTEST_ONLY')}
                >
                  <strong>
                    <span className="inline-flex-icon">
                      <FlaskConical size={14} aria-hidden="true" />
                      <span>Backtest-Only Strategy</span>
                    </span>
                  </strong>
                  <span>Experimental idea — kept separate from Real/Prop strategies</span>
                </button>
              </div>
            </div>

            {strategyScope === 'LIVE_PROP' ? (
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-sess-strategy">
                  SELECT LIVE / PROP STRATEGY *
                </label>
                {strategies.length === 0 ? (
                  <p className="muted" style={{ fontSize: '0.83rem', margin: '0.15rem 0 0' }}>
                    No strategies found in your Strategies menu yet — create one there first or
                    choose <strong>Backtest-Only Strategy</strong> above.
                  </p>
                ) : (
                  <select
                    id="bt-sess-strategy"
                    className="select wizard-input"
                    value={strategyId}
                    onChange={(e) => handleSelectStrategyId(e.target.value)}
                  >
                    <option value="">Choose a strategy from Strategies...</option>
                    {strategies.map((s) => {
                      const pairsLabel =
                        Array.isArray(s.applicablePairs) && s.applicablePairs.length > 0
                          ? ` (${s.applicablePairs.join(', ')})`
                          : '';
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name}
                          {pairsLabel}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            ) : (
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-custom-strategy">
                  EXPERIMENTAL STRATEGY NAME *
                </label>
                <input
                  id="bt-custom-strategy"
                  type="text"
                  className="input wizard-input"
                  maxLength={160}
                  value={customStrategyName}
                  onChange={(e) => setCustomStrategyName(e.target.value)}
                  placeholder="e.g., Asia Sweep Experimental v1"
                />
              </div>
            )}

            <div className="form-grid-2">
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-sess-name">
                  SESSION NAME *
                </label>
                <input
                  id="bt-sess-name"
                  type="text"
                  className="input wizard-input"
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Q3 Gold Replay"
                />
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-sess-symbol">
                  SYMBOL *
                </label>
                <SymbolPicker
                  id="bt-sess-symbol"
                  mode="single"
                  value={symbol}
                  onChange={setSymbol}
                  placeholder="Search & pick symbol..."
                />
              </div>
            </div>

            <div className="field">
              <label className="wizard-section-label">TIMEFRAME</label>
              <div className="wizard-pill-group">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    className={`wizard-pill ${timeframe === tf ? 'active' : ''}`}
                    onClick={() => setTimeframe(tf)}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-date-from">
                  TEST PERIOD FROM
                </label>
                <input
                  id="bt-date-from"
                  type="date"
                  className="input wizard-input"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-date-to">
                  TEST PERIOD TO
                </label>
                <input
                  id="bt-date-to"
                  type="date"
                  className="input wizard-input"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-start-bal">
                  STARTING BALANCE ({currency}) *
                </label>
                <input
                  id="bt-start-bal"
                  type="number"
                  min="1"
                  step="100"
                  className="input wizard-input"
                  value={startingBalance}
                  onChange={(e) => setStartingBalance(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-risk-pct">
                  RISK PER TRADE (%) *
                </label>
                <input
                  id="bt-risk-pct"
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.25"
                  className="input wizard-input"
                  value={riskPerTradePercent}
                  onChange={(e) => setRiskPerTradePercent(e.target.value)}
                />
                <span className="muted" style={{ fontSize: '0.76rem' }}>
                  1R = {formatCurrencyAmount(riskUnitDollars, currency)} simulated risk
                </span>
              </div>
            </div>

            {isEditing && (
              <div className="field">
                <label className="wizard-section-label" htmlFor="bt-sess-status">
                  SESSION STATUS
                </label>
                <select
                  id="bt-sess-status"
                  className="select wizard-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>
            )}

            <div className="field">
              <label className="wizard-section-label" htmlFor="bt-sess-notes">
                SESSION NOTES
              </label>
              <textarea
                id="bt-sess-notes"
                className="textarea wizard-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Hypothesis, timing window, execution criteria..."
              />
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert" style={{ marginTop: '0.9rem' }}>
              {error}
            </div>
          )}

          <div className="wizard-footer" style={{ marginTop: '1.15rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={handleSubmit}
            >
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Session'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
