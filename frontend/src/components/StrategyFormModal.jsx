import { useEffect, useState } from 'react';
import { Check, CheckCircle2, LogOut, Pencil, ShieldCheck } from 'lucide-react';
import SymbolIcon from './SymbolIcon.jsx';
import SymbolPicker from './SymbolPicker.jsx';

export const PLAYBOOK_SESSIONS = [
  { value: 'NY_AM', label: 'NY AM' },
  { value: 'NY_PM', label: 'NY PM' },
  { value: 'LONDON', label: 'London' },
  { value: 'ASIA', label: 'Asia' },
  { value: 'NO_SESSION', label: 'No session' },
];

export const SESSION_DISPLAY_MAP = {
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
  { num: 1, label: 'Identity & Markets' },
  { num: 2, label: 'Rules & Checklist' },
  { num: 3, label: 'Review & Save' },
];

export function parseRuleLines(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*\u2022]\s*/, '').trim())
    .filter(Boolean);
}

function RuleChecklistBuilder({
  id,
  label,
  hint,
  placeholder,
  items,
  onChange,
}) {
  const [draft, setDraft] = useState('');

  function handleAdd() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!items.includes(trimmed)) {
      onChange([...items, trimmed]);
    }
    setDraft('');
  }

  function handleRemove(index) {
    onChange(items.filter((_, idx) => idx !== index));
  }

  return (
    <div className="playbook-builder-box">
      <div className="playbook-builder-head">
        <label className="wizard-section-label" htmlFor={id} style={{ marginBottom: 0 }}>
          {label}
        </label>
        {hint && <span className="muted" style={{ fontSize: '0.75rem' }}>{hint}</span>}
      </div>

      <div className="playbook-builder-input-row">
        <input
          id={id}
          type="text"
          className="input wizard-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={handleAdd}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleAdd();
            }
          }}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm playbook-builder-add-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleAdd}
        >
          + Add
        </button>
      </div>

      {items.length > 0 && (
        <ul className="playbook-rule-chips">
          {items.map((rule, idx) => (
            <li key={`${rule}-${idx}`} className="playbook-rule-chip">
              <span className="playbook-rule-chip-num">{idx + 1}.</span>
              <span className="playbook-rule-chip-text">{rule}</span>
              <button
                type="button"
                className="playbook-rule-chip-remove"
                aria-label={`Remove rule: ${rule}`}
                onClick={() => handleRemove(idx)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function StrategyFormModal({
  strategy = null,
  onClose,
  onSave,
}) {
  const isEditing = Boolean(strategy);
  const seed = strategy || {};
  const [step, setStep] = useState(1);

  const [name, setName] = useState(seed.name || '');
  const [description, setDescription] = useState(seed.description || '');
  const [applicablePairs, setApplicablePairs] = useState(
    Array.isArray(seed.applicablePairs) ? seed.applicablePairs : []
  );
  const [applicableSessions, setApplicableSessions] = useState(
    Array.isArray(seed.applicableSessions) ? seed.applicableSessions : []
  );
  const [status, setStatus] = useState(seed.status || 'ACTIVE');

  const [entryList, setEntryList] = useState(() => parseRuleLines(seed.entryConditions));
  const [exitList, setExitList] = useState(() => parseRuleLines(seed.exitConditions));
  const [riskRulesList, setRiskRulesList] = useState(() => [
    ...new Set([
      ...parseRuleLines(seed.tradingRules),
      ...parseRuleLines(seed.riskManagementRules),
    ]),
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function toggleSession(sessionValue) {
    setApplicableSessions((prev) =>
      prev.includes(sessionValue)
        ? prev.filter((s) => s !== sessionValue)
        : [...prev, sessionValue]
    );
  }

  function validateStep1() {
    if (!name.trim()) {
      setError('Strategy name is required.');
      return false;
    }
    if (name.trim().length > 120) {
      setError('Strategy name cannot exceed 120 characters.');
      return false;
    }
    setError(null);
    return true;
  }

  function handleNext(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (step === 1 && !validateStep1()) return;
    setError(null);
    setStep((prev) => Math.min(3, prev + 1));
  }

  function handlePrev(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);
    setStep((prev) => Math.max(1, prev - 1));
  }

  async function handleFinalSave(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (step !== 3) return;
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        entryConditions: entryList.length > 0 ? entryList.join('\n') : null,
        exitConditions: exitList.length > 0 ? exitList.join('\n') : null,
        tradingRules: riskRulesList.length > 0 ? riskRulesList.join('\n') : null,
        riskManagementRules: null,
        applicablePairs: applicablePairs
          .map((p) => String(p).trim().toUpperCase())
          .filter(Boolean),
        applicableSessions,
        status,
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save strategy.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? `Edit ${strategy.name}` : 'New Strategy Playbook'}
      onClick={onClose}
    >
      <div className="modal-panel wizard-modal playbook-wizard" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">
              {isEditing
                ? `Edit Strategy — ${strategy.name}`
                : 'Create Strategy Playbook'}
            </h2>
            <p className="wizard-subtitle">
              Step {step} of {STEPS.length} · {STEPS[step - 1].label}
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

        {/* 3-Step Progress Stepper */}
        <div className="wizard-stepper" aria-label="Strategy setup steps">
          {STEPS.map((st, idx) => {
            const isActive = step === st.num;
            const isDone = step > st.num;
            return (
              <div key={st.num} className="wizard-step-item">
                <button
                  type="button"
                  className={`wizard-step-btn ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                  onClick={() => {
                    if (st.num === 1 || step > 1 || validateStep1()) {
                      setError(null);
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
          {/* ================= STEP 1: IDENTITY & MARKETS ================= */}
          {step === 1 && (
            <div className="form-stack">
              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="pb-name">
                    STRATEGY NAME *
                  </label>
                  <input
                    id="pb-name"
                    type="text"
                    className="input wizard-input"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., NY AM Silver Bullet"
                  />
                </div>

                {isEditing && (
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="pb-status">
                      STATUS
                    </label>
                    <select
                      id="pb-status"
                      className="select wizard-input"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="pb-desc">
                  DESCRIPTION / EDGE THESIS
                </label>
                <textarea
                  id="pb-desc"
                  className="textarea wizard-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Why does this setup have a repeatable statistical edge?"
                />
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="pb-pairs">
                  APPLICABLE SYMBOLS
                </label>
                <SymbolPicker
                  id="pb-pairs"
                  mode="multi"
                  value={applicablePairs}
                  onChange={setApplicablePairs}
                  placeholder="Search & pick symbols (e.g., XAUUSD, EURUSD, NAS100)..."
                />
              </div>

              <div className="field">
                <label className="wizard-section-label">BEST TRADING SESSIONS</label>
                <div className="wizard-pill-group">
                  {PLAYBOOK_SESSIONS.map((sess) => {
                    const active = applicableSessions.includes(sess.value);
                    return (
                      <button
                        key={sess.value}
                        type="button"
                        className={`wizard-pill ${active ? 'active' : ''}`}
                        onClick={() => toggleSession(sess.value)}
                      >
                        {sess.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 2: RULES & CHECKLIST ================= */}
          {step === 2 && (
            <div className="form-stack">
              <RuleChecklistBuilder
                id="pb-entry-input"
                label="1. ENTRY CONDITIONS"
                hint="What must align before entering"
                placeholder="e.g., Liquidity sweep of Asian high/low + M5 FVG retest..."
                items={entryList}
                onChange={setEntryList}
              />

              <RuleChecklistBuilder
                id="pb-exit-input"
                label="2. EXIT & TAKE-PROFIT CONDITIONS"
                hint="Where to take profits / move to BE"
                placeholder="e.g., Move SL to breakeven at +1.5R; full TP at opposing liquidity..."
                items={exitList}
                onChange={setExitList}
              />

              <RuleChecklistBuilder
                id="pb-risk-input"
                label="3. TRADING & RISK MANAGEMENT RULES"
                hint="Max risk %, invalidation rules"
                placeholder="e.g., Max 1% risk per trade; no entries 15m before red-folder news..."
                items={riskRulesList}
                onChange={setRiskRulesList}
              />
            </div>
          )}

          {/* ================= STEP 3: REVIEW & SAVE ================= */}
          {step === 3 && (
            <div className="form-stack">
              <div className="playbook-review-card">
                <div className="playbook-review-top">
                  <div>
                    <div className="actions-row" style={{ gap: '0.5rem' }}>
                      <h3 style={{ fontSize: '1.12rem' }}>{name.trim()}</h3>
                      <span
                        className={`badge ${status === 'ACTIVE' ? 'badge-success' : 'badge-muted'}`}
                      >
                        {status}
                      </span>
                    </div>
                    {description.trim() && (
                      <p className="muted" style={{ fontSize: '0.85rem', marginTop: '0.3rem' }}>
                        {description.trim()}
                      </p>
                    )}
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

                <div className="playbook-review-scope">
                  <div>
                    <span className="ticket-spec-label">Applicable Symbols</span>
                    {applicablePairs.length === 0 ? (
                      <p className="muted" style={{ fontSize: '0.82rem' }}>
                        All symbols
                      </p>
                    ) : (
                      <div className="actions-row" style={{ gap: '0.35rem', marginTop: '0.25rem' }}>
                        {applicablePairs.map((pair) => (
                          <span key={pair} className="sym-picker-chip">
                            <SymbolIcon symbol={pair} size={15} />
                            <span>{pair}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="ticket-spec-label">Best Trading Sessions</span>
                    {applicableSessions.length === 0 ? (
                      <p className="muted" style={{ fontSize: '0.82rem' }}>
                        Any session
                      </p>
                    ) : (
                      <div className="actions-row" style={{ gap: '0.35rem', marginTop: '0.25rem' }}>
                        {applicableSessions.map((sess) => (
                          <span key={sess} className="badge badge-info">
                            {SESSION_DISPLAY_MAP[sess] || sess}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="playbook-review-card">
                <div className="playbook-review-top" style={{ marginBottom: '0.35rem' }}>
                  <span className="ticket-section-label" style={{ marginBottom: 0 }}>
                    Rules &amp; Checklist ({entryList.length + exitList.length + riskRulesList.length} rules)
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

                <div className="playbook-review-rules-stack">
                  <div className="playbook-rule-box">
                    <span className="ticket-spec-label">
                      <span className="inline-flex-icon">
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Entry Conditions ({entryList.length})</span>
                      </span>
                    </span>
                    {entryList.length === 0 ? (
                      <span className="muted" style={{ fontSize: '0.82rem' }}>None added</span>
                    ) : (
                      <ul className="playbook-preview-list">
                        {entryList.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="playbook-rule-box">
                    <span className="ticket-spec-label">
                      <span className="inline-flex-icon">
                        <LogOut size={13} aria-hidden="true" />
                        <span>Exit &amp; Take-Profit Conditions ({exitList.length})</span>
                      </span>
                    </span>
                    {exitList.length === 0 ? (
                      <span className="muted" style={{ fontSize: '0.82rem' }}>None added</span>
                    ) : (
                      <ul className="playbook-preview-list">
                        {exitList.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </div>

                  <div className="playbook-rule-box">
                    <span className="ticket-spec-label">
                      <span className="inline-flex-icon">
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span>Trading &amp; Risk Rules ({riskRulesList.length})</span>
                      </span>
                    </span>
                    {riskRulesList.length === 0 ? (
                      <span className="muted" style={{ fontSize: '0.82rem' }}>None added</span>
                    ) : (
                      <ul className="playbook-preview-list">
                        {riskRulesList.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-error" role="alert" style={{ marginTop: '0.9rem' }}>
              {error}
            </div>
          )}

          {/* Footer Navigation (explicit type="button" — never prematurely submits) */}
          <div className="wizard-footer" style={{ marginTop: '1.15rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={step === 1 ? onClose : handlePrev}
            >
              {step === 1 ? 'Cancel' : '← Prev'}
            </button>

            {step < 3 ? (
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
                    ? 'Update Strategy'
                    : 'Save Strategy'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
