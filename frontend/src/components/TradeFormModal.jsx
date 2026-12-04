import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Camera,
  Check,
  Clock,
  CloudSun,
  Compass,
  Crown,
  Eye,
  Flame,
  Globe,
  Home,
  Newspaper,
  Pencil,
  Scale,
  ShieldCheck,
  Snowflake,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import AuthenticatedImage from './AuthenticatedImage.jsx';
import SymbolIcon from './SymbolIcon.jsx';
import SymbolPicker from './SymbolPicker.jsx';

const SCREENSHOT_CATEGORIES = [
  { value: 'BEFORE_ENTRY', label: 'Before Entry' },
  { value: 'ENTRY', label: 'Entry' },
  { value: 'DURING_TRADE', label: 'During Trade' },
  { value: 'EXIT', label: 'Exit' },
  { value: 'POST_TRADE_ANALYSIS', label: 'Post-Trade' },
];

const OUTCOME_OPTIONS = [
  { value: 'WIN', label: 'Win', tone: 'win', Icon: TrendingUp },
  { value: 'BREAK_EVEN', label: 'BE', tone: 'be', Icon: Scale },
  { value: 'LOSS', label: 'Loss', tone: 'loss', Icon: TrendingDown },
  { value: 'MISSED', label: 'Missed trade', tone: 'missed', Icon: Eye },
];

const SESSION_OPTIONS = [
  { value: 'NY_AM', label: 'NY AM' },
  { value: 'NY_PM', label: 'NY PM' },
  { value: 'LONDON', label: 'London' },
  { value: 'ASIA', label: 'Asia' },
  { value: 'NO_SESSION', label: 'No session' },
];

const GRADE_OPTIONS = [
  { grade: 'F', Icon: AlertTriangle, caption: 'Rule blowup' },
  { grade: 'D', Icon: TrendingDown, caption: 'Poor execution' },
  { grade: 'C', Icon: Scale, caption: 'Sloppy / average' },
  { grade: 'B', Icon: Check, caption: 'Solid, minor slip' },
  { grade: 'A', Icon: Flame, caption: 'Textbook execution' },
  { grade: 'S', Icon: Crown, caption: 'Flawless A+ setup' },
];

const EMOTION_PILLS = [
  { value: 'Disciplined', label: 'Disciplined' },
  { value: 'Calm', label: 'Calm' },
  { value: 'Patient', label: 'Patient' },
  { value: 'Focused', label: 'Focused' },
  { value: 'Confident', label: 'Confident' },
  { value: 'Hesitant', label: 'Hesitant' },
  { value: 'Doubtful', label: 'Doubtful' },
  { value: 'Anxious', label: 'Anxious' },
  { value: 'Distracted', label: 'Distracted' },
  { value: 'Impatient', label: 'Impatient' },
  { value: 'FOMO', label: 'FOMO' },
  { value: 'Greedy', label: 'Greedy' },
  { value: 'Frustrated', label: 'Frustrated' },
  { value: 'Angry', label: 'Angry' },
  { value: 'Revenge urge', label: 'Revenge urge' },
];

const SIT_OUT_OPTIONS = [
  'Yes — disciplined sit-out',
  'No — avoidance / hesitation',
  'Market closed / holiday',
];

const NO_TRADE_REASON_PILLS = [
  { value: 'No setup showed up', label: 'No setup showed up', Icon: Compass },
  { value: 'Rules kept me out', label: 'Rules kept me out', Icon: ShieldCheck },
  { value: 'Chose to rest', label: 'Chose to rest', Icon: CloudSun },
  { value: 'News / high impact', label: 'News / high impact', Icon: Newspaper },
  { value: 'Cooling off after losses', label: 'Cooling off after losses', Icon: Snowflake },
  { value: 'Target already hit', label: 'Target already hit', Icon: Target },
  { value: 'Was tilted / not right', label: 'Was tilted / not right', Icon: Flame },
  { value: 'Missed the session', label: 'Missed the session', Icon: Clock },
  { value: 'Scared to pull trigger', label: 'Scared to pull trigger', Icon: AlertTriangle },
  { value: 'Life got in the way', label: 'Life got in the way', Icon: Home },
];

function getConfidenceFeedback(score) {
  const num = Number(score);
  if (num <= 20) {
    return { label: 'LOW CONVICTION', subtitle: 'Gut feel' };
  }
  if (num <= 40) {
    return { label: 'CAUTIOUS', subtitle: 'Wait for cleaner confirmation' };
  }
  if (num <= 65) {
    return { label: 'DECENT LOOK', subtitle: 'Playable, but keep the size honest' };
  }
  if (num <= 85) {
    return { label: 'HIGH CONFIDENCE', subtitle: 'A-setup alignment, execute cleanly' };
  }
  return { label: 'MAX CONVICTION', subtitle: 'Full send' };
}

function getAccountDotColor(accountType) {
  switch (accountType) {
    case 'LIVE':
    case 'PROP_FUNDED':
      return '#10b981';
    case 'PROP_CHALLENGE':
      return '#38bdf8';
    case 'DEMO':
    default:
      return '#f59e0b';
  }
}

function getInitialAmountDisplay(trade) {
  if (!trade) return '';
  if (trade.outcome === 'MISSED') return '0';
  if (trade.netResult === null || trade.netResult === undefined) return '';
  if (trade.outcome === 'LOSS') {
    const abs = Math.abs(Number(trade.netResult));
    return Number.isFinite(abs) ? String(abs) : String(trade.netResult).replace(/^-/, '');
  }
  return String(trade.netResult);
}

function getInitialConfidence(trade) {
  const raw = trade?.psychology?.entryConfidence;
  if (raw === null || raw === undefined) return 50;
  const num = Number(raw);
  if (!Number.isFinite(num)) return 50;
  // Normalize legacy 1-10 confidence values cleanly if editing older trades
  return num >= 0 && num <= 10 && trade?.psychology?.entryConfidence <= 10 ? num : num;
}

export default function TradeFormModal({
  trade = null,
  accounts = [],
  strategies = [],
  defaultAccountId = '',
  onClose,
  onSave,
}) {
  const { preferences } = useAuth();
  const isEditing = Boolean(trade);
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status !== 'ARCHIVED'),
    [accounts]
  );

  const preferredDefaultAcc =
    preferences?.defaultAccountId &&
    activeAccounts.some((a) => a.id === preferences.defaultAccountId)
      ? preferences.defaultAccountId
      : '';

  const fallbackAccountId =
    trade?.accountId ||
    (defaultAccountId && defaultAccountId !== 'AGGREGATED' ? defaultAccountId : '') ||
    preferredDefaultAcc ||
    activeAccounts[0]?.id ||
    '';

  const [mode, setMode] = useState('TRADE'); // 'TRADE' | 'NO_TRADE'
  const [step, setStep] = useState(1);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Shared Account selection
  const [selectedAccountIds, setSelectedAccountIds] = useState(() =>
    fallbackAccountId ? [fallbackAccountId] : []
  );

  // Trade mode state
  const [tradeDate, setTradeDate] = useState(
    trade?.tradeDate ? String(trade.tradeDate).slice(0, 10) : todayStr
  );
  const [pair, setPair] = useState(trade?.pair || '');
  const [position, setPosition] = useState(trade?.position || 'BUY');
  const [outcome, setOutcome] = useState(
    trade?.outcome && trade.outcome !== 'PENDING' ? trade.outcome : 'WIN'
  );
  const [amountInput, setAmountInput] = useState(() => getInitialAmountDisplay(trade));
  const [rMultiple, setRMultiple] = useState(trade?.rMultiple ?? '');
  const [strategyId, setStrategyId] = useState(trade?.strategyId || '');
  const [tradingSession, setTradingSession] = useState(
    trade?.tradingSession || preferences?.defaultSession || 'NY_AM'
  );
  const activeTradingRules = useMemo(
    () => (Array.isArray(preferences?.tradingRules) ? preferences.tradingRules.filter((r) => r?.enabled !== false && r?.text) : []),
    [preferences?.tradingRules]
  );

  // Trade psychology state
  const p = trade?.psychology || {};
  const [tradeGrade, setTradeGrade] = useState(trade?.tradeGrade || 'B');
  const [entryConfidence, setEntryConfidence] = useState(() => getInitialConfidence(trade));
  const [selectedEmotions, setSelectedEmotions] = useState(() => {
    const combined = [
      ...(p.emotionsBefore || []),
      ...(p.emotionsDuring || []),
      ...(p.emotionsAfter || []),
    ];
    return [...new Set(combined)];
  });
  const [brokeRule, setBrokeRule] = useState(p.planCompliance === false);
  const [tradeNotes, setTradeNotes] = useState(trade?.notes || p.notes || '');

  // No-Trade Day state
  const [noTradeDate, setNoTradeDate] = useState(todayStr);
  const [sitOutAssessment, setSitOutAssessment] = useState(SIT_OUT_OPTIONS[0]);
  const [noTradeReasons, setNoTradeReasons] = useState([]);
  const [noTradeEmotions, setNoTradeEmotions] = useState([]);
  const [noTradeNotes, setNoTradeNotes] = useState('');

  // Unlimited screenshots queue ({ id, file, previewUrl, category })
  const [queuedScreenshots, setQueuedScreenshots] = useState([]);
  const [existingScreenshots, setExistingScreenshots] = useState(trade?.screenshots || []);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      for (const item of queuedScreenshots) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [queuedScreenshots]);

  const allSelected =
    activeAccounts.length > 0 &&
    activeAccounts.every((acc) => selectedAccountIds.includes(acc.id));

  function toggleAllAccounts() {
    if (allSelected) {
      setSelectedAccountIds(activeAccounts[0]?.id ? [activeAccounts[0].id] : []);
    } else {
      setSelectedAccountIds(activeAccounts.map((acc) => acc.id));
    }
  }

  function toggleAccount(accountId) {
    if (isEditing) {
      setSelectedAccountIds([accountId]);
      return;
    }
    setSelectedAccountIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId]
    );
  }

  function toggleMultiItem(list, setList, value) {
    setList((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
  }

  function appendScreenshotFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const incoming = [];
    let rejected = false;

    for (const file of Array.from(fileList)) {
      if (!allowed.has(file.type)) {
        rejected = true;
        continue;
      }
      incoming.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        category: 'ENTRY',
      });
    }

    if (rejected) {
      setError('Some skipped files were not PNG, JPEG, or WebP images.');
    } else {
      setError(null);
    }

    if (incoming.length > 0) {
      setQueuedScreenshots((prev) => [...prev, ...incoming]);
    }
  }

  function removeQueuedScreenshot(id) {
    setQueuedScreenshots((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function updateQueuedScreenshotCategory(id, category) {
    setQueuedScreenshots((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category } : item))
    );
  }

  async function handleDeleteExistingScreenshot(screenshotId) {
    if (!trade?.id) return;
    setError(null);
    try {
      await api.trades.deleteScreenshot(trade.id, screenshotId);
      setExistingScreenshots((prev) => prev.filter((s) => s.id !== screenshotId));
    } catch (err) {
      setError(err.message);
    }
  }

  function validateStep1() {
    if (selectedAccountIds.length === 0) {
      setError('Select at least one trading account.');
      return false;
    }

    if (mode === 'NO_TRADE') {
      if (!noTradeDate) {
        setError('Please select a date.');
        return false;
      }
      setError(null);
      return true;
    }

    if (!tradeDate) {
      setError('Trade date is required.');
      return false;
    }
    if (!pair.trim()) {
      setError('Symbol / currency pair is required (e.g., XAUUSD, EUR/USD).');
      return false;
    }

    if (outcome === 'WIN' || outcome === 'LOSS') {
      const num = Number(amountInput);
      if (amountInput === '' || !Number.isFinite(num) || Math.abs(num) === 0) {
        setError(`Enter a non-zero dollar amount for a ${outcome === 'WIN' ? 'Win' : 'Loss'} trade.`);
        return false;
      }
    }

    if (outcome === 'BREAK_EVEN' && amountInput !== '') {
      const num = Number(amountInput);
      if (!Number.isFinite(num)) {
        setError('Enter a valid number for BE drift (or leave blank for $0.00).');
        return false;
      }
    }

    setError(null);
    return true;
  }

  function handleNextStep(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (step === 1 && !validateStep1()) {
      return;
    }
    setError(null);
    setStep((prev) => Math.min(4, prev + 1));
  }

  function handlePrevStep(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);
    setStep((prev) => Math.max(1, prev - 1));
  }

  function goToStep(e, targetStep) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setError(null);
    setStep(targetStep);
  }

  function computeSignedNetResult() {
    if (outcome === 'MISSED') return '0';
    if (outcome === 'BREAK_EVEN') {
      return amountInput === '' ? '0' : String(Number(amountInput));
    }
    const absVal = Math.abs(Number(amountInput));
    if (outcome === 'LOSS') return String(-absVal);
    return String(absVal);
  }

  async function uploadTradeScreenshotsToTargets(tradeIds) {
    if (queuedScreenshots.length === 0 || tradeIds.length === 0) return;
    const groupedByCategory = new Map();
    for (const item of queuedScreenshots) {
      const cat = item.category || 'ENTRY';
      if (!groupedByCategory.has(cat)) groupedByCategory.set(cat, []);
      groupedByCategory.get(cat).push(item.file);
    }

    for (const targetTradeId of tradeIds) {
      for (const [cat, files] of groupedByCategory.entries()) {
        const fd = new FormData();
        fd.append('category', cat);
        for (const f of files) {
          fd.append('screenshots', f);
        }
        await api.trades.uploadScreenshots(targetTradeId, fd);
      }
    }
  }

  async function handleFinalSave(e, { allowQuick = false } = {}) {
    if (e) e.preventDefault();
    if (!allowQuick && step !== 4) return;
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (mode === 'NO_TRADE') {
        const savedJournalIds = [];
        const basePayload = {
          journalDate: noTradeDate,
          isNoTradeDay: true,
          sitOutAssessment,
          noTradeReasons,
          emotions: noTradeEmotions,
          notes: noTradeNotes.trim() || null,
        };

        for (const accountId of selectedAccountIds) {
          try {
            const res = await api.journals.create({ ...basePayload, accountId });
            if (res?.data?.journal?.id) {
              savedJournalIds.push(res.data.journal.id);
            }
          } catch (err) {
            if (err.code === 'JOURNAL_EXISTS') {
              const existingRes = await api.journals.list({
                accountId,
                startDate: noTradeDate,
                endDate: noTradeDate,
              });
              const existing = existingRes?.data?.journals?.[0];
              if (existing?.id) {
                const updatedRes = await api.journals.update(existing.id, basePayload);
                savedJournalIds.push(updatedRes?.data?.journal?.id || existing.id);
              } else {
                throw err;
              }
            } else {
              throw err;
            }
          }
        }

        if (queuedScreenshots.length > 0) {
          for (const jId of savedJournalIds) {
            const fd = new FormData();
            for (const item of queuedScreenshots) {
              fd.append('screenshots', item.file);
            }
            await api.journals.uploadScreenshots(jId, fd);
          }
        }

        window.dispatchEvent(new CustomEvent('forex-journal:journal-saved'));
        onClose();
        return;
      }

      // TRADE mode save
      const payload = {
        ...(isEditing ? { accountId: selectedAccountIds[0] } : { accountIds: selectedAccountIds }),
        strategyId: strategyId || null,
        tradeDate,
        pair: pair.trim().toUpperCase(),
        position,
        tradeStatus: 'CLOSED',
        outcome,
        netResult: computeSignedNetResult(),
        rMultiple: rMultiple !== '' && rMultiple !== null ? String(rMultiple).trim() : null,
        tradingSession: tradingSession || null,
        tradeGrade: tradeGrade || null,
        notes: tradeNotes.trim() || null,
        psychology: {
          emotionsBefore: selectedEmotions,
          emotionsDuring: [],
          emotionsAfter: [],
          entryConfidence: Number(entryConfidence),
          mistakes: [],
          planCompliance: brokeRule ? false : true,
          notes: tradeNotes.trim() || null,
        },
      };

      const saveResult = await onSave(payload);
      const createdTrades = Array.isArray(saveResult)
        ? saveResult
        : saveResult?.id
          ? [saveResult]
          : trade?.id
            ? [trade]
            : [];
      const targetIds = createdTrades.map((t) => t.id).filter(Boolean);

      await uploadTradeScreenshotsToTargets(targetIds);
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save entry.');
    } finally {
      setSubmitting(false);
    }
  }

  const stepLabels =
    mode === 'NO_TRADE'
      ? ['Details', 'Psychology & Notes', 'Screenshots', 'Review']
      : ['Trade Details', 'Psychology', 'Screenshots', 'Review'];

  const activeGradeObj =
    GRADE_OPTIONS.find((g) => g.grade === tradeGrade) || GRADE_OPTIONS[3];
  const confidenceMeta = getConfidenceFeedback(entryConfidence);

  const selectedAccountObjects = activeAccounts.filter((a) =>
    selectedAccountIds.includes(a.id)
  );
  const selectedStrategyName =
    strategies.find((s) => s.id === strategyId)?.name || 'None';
  const selectedSessionLabel =
    SESSION_OPTIONS.find((s) => s.value === tradingSession)?.label || '—';

  const signedNetPreview = useMemo(() => {
    if (outcome === 'MISSED') return '$0.00 (Missed)';
    if (outcome === 'BREAK_EVEN') {
      const n = amountInput === '' ? 0 : Number(amountInput);
      if (!Number.isFinite(n)) return '$0.00';
      return `${n < 0 ? '-' : '+'}$${Math.abs(n).toFixed(2)} (BE Drift)`;
    }
    const n = Math.abs(Number(amountInput || 0));
    if (!Number.isFinite(n)) return '$0.00';
    return outcome === 'LOSS' ? `-$${n.toFixed(2)}` : `+$${n.toFixed(2)}`;
  }, [outcome, amountInput]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Trade' : 'Log a Trade'}
      onClick={onClose}
    >
      <div className="modal-panel wizard-modal" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="wizard-header">
          <div>
            <h2 className="wizard-title">
              {isEditing
                ? `Edit Trade — ${trade.pair}`
                : mode === 'NO_TRADE'
                  ? 'Log a No-Trade Day'
                  : 'Log a Trade'}
            </h2>
            <p className="wizard-subtitle">
              {mode === 'NO_TRADE'
                ? 'Disciplined patience is a position — document why you stayed flat.'
                : 'Capture execution, mindset, and TradingView charts in 4 quick steps.'}
            </p>
          </div>
          <button type="button" className="wizard-close-btn" onClick={onClose} aria-label="Close modal">
            ×
          </button>
        </div>

        {/* Top Mode Switcher (Visible at top of Step 1 when creating) */}
        {!isEditing && step === 1 && (
          <div className="wizard-mode-switcher" role="tablist" aria-label="Entry mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'TRADE'}
              className={`wizard-mode-btn ${mode === 'TRADE' ? 'active' : ''}`}
              onClick={() => {
                setMode('TRADE');
                setError(null);
              }}
            >
              <span className="inline-flex-icon">
                <TrendingUp size={14} aria-hidden="true" />
                <span>I traded today</span>
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'NO_TRADE'}
              className={`wizard-mode-btn ${mode === 'NO_TRADE' ? 'active' : ''}`}
              onClick={() => {
                setMode('NO_TRADE');
                setError(null);
              }}
            >
              <span className="inline-flex-icon">
                <Ban size={14} aria-hidden="true" />
                <span>No Trade Day</span>
              </span>
            </button>
          </div>
        )}

        {/* 4-Step Progress Stepper Bar */}
        <div className="wizard-stepper" aria-label="Progress steps">
          {stepLabels.map((label, idx) => {
            const num = idx + 1;
            const isActive = step === num;
            const isDone = step > num;
            return (
              <div key={label} className="wizard-step-item">
                <button
                  type="button"
                  className={`wizard-step-btn ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (num === 1 || step > 1 || validateStep1()) {
                      setError(null);
                      setStep(num);
                    }
                  }}
                >
                  <span className="wizard-step-circle">
                    {isDone ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : num}
                  </span>
                  <span className="wizard-step-label">{label}</span>
                </button>
                {idx < stepLabels.length - 1 && (
                  <span className={`wizard-step-line ${isDone ? 'done' : ''}`} aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '0.9rem' }}>
            {error}
          </div>
        )}

        {/* Step Body */}
        <div className="wizard-body">
          {/* ================= STEP 1 ================= */}
          {step === 1 && mode === 'TRADE' && (
            <div className="form-stack">
              {/* 1. ACCOUNTS */}
              <div className="field">
                <label className="wizard-section-label">
                  ACCOUNTS{' '}
                  <span className="wizard-label-hint">
                    (pick one, several, or all to journal a copy trade into every account at once)
                  </span>
                </label>
                {activeAccounts.length === 0 ? (
                  <p className="muted">No active trading accounts found. Create an account first.</p>
                ) : (
                  <div className="wizard-pill-group">
                    {!isEditing && activeAccounts.length > 1 && (
                      <button
                        type="button"
                        className={`wizard-pill ${allSelected ? 'active' : ''}`}
                        onClick={toggleAllAccounts}
                      >
                        {allSelected ? (
                          <span className="inline-flex-icon">
                            <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                            <span>All</span>
                          </span>
                        ) : (
                          'All'
                        )}
                      </button>
                    )}
                    {activeAccounts.map((acc) => {
                      const selected = selectedAccountIds.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          className={`wizard-pill ${selected ? 'active' : ''}`}
                          onClick={() => toggleAccount(acc.id)}
                        >
                          <span
                            className="wizard-account-dot"
                            style={{ background: getAccountDotColor(acc.accountType) }}
                            aria-hidden="true"
                          />
                          <span>{acc.accountName}</span>
                          {selected && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. DATE | SYMBOL | DIRECTION */}
              <div className="wizard-row-3">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="wf-date">
                    DATE
                  </label>
                  <input
                    id="wf-date"
                    type="date"
                    className="input wizard-input"
                    value={tradeDate}
                    onChange={(e) => setTradeDate(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="wizard-section-label" htmlFor="wf-pair">
                    SYMBOL
                  </label>
                  <SymbolPicker
                    id="wf-pair"
                    mode="single"
                    value={pair}
                    onChange={setPair}
                    placeholder="Pick symbol (XAUUSD, EURUSD, NAS100)..."
                  />
                </div>

                <div className="field">
                  <label className="wizard-section-label">DIRECTION</label>
                  <div className="wizard-direction-row">
                    <button
                      type="button"
                      className={`wizard-dir-btn long ${position === 'BUY' ? 'active' : ''}`}
                      onClick={() => setPosition('BUY')}
                    >
                      ▲ Long
                    </button>
                    <button
                      type="button"
                      className={`wizard-dir-btn short ${position === 'SELL' ? 'active' : ''}`}
                      onClick={() => setPosition('SELL')}
                    >
                      ▼ Short
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. OUTCOME * | AMOUNT ($) / BE DRIFT ($) | RR */}
              <div className="wizard-outcome-grid">
                <div className="field">
                  <label className="wizard-section-label">OUTCOME *</label>
                  <div className="wizard-pill-group">
                    {OUTCOME_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`wizard-pill wizard-outcome-pill ${opt.tone} ${
                          outcome === opt.value ? 'active' : ''
                        }`}
                        onClick={() => {
                          setOutcome(opt.value);
                          if (opt.value === 'MISSED') {
                            setAmountInput('0');
                          } else if (opt.value === 'WIN' || opt.value === 'LOSS') {
                            if (amountInput !== '' && Number.isFinite(Number(amountInput))) {
                              const abs = Math.abs(Number(amountInput));
                              setAmountInput(abs === 0 ? '' : String(abs));
                            }
                          }
                        }}
                      >
                        <span className="inline-flex-icon">
                          <opt.Icon size={13} aria-hidden="true" />
                          <span>{opt.label}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {outcome !== 'MISSED' && (
                  <div className="field">
                    <label className="wizard-section-label" htmlFor="wf-amount">
                      {outcome === 'BREAK_EVEN' ? 'BE DRIFT ($)' : 'AMOUNT ($)'}
                    </label>
                    <input
                      id="wf-amount"
                      type="number"
                      step="0.01"
                      className="input wizard-input"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder={outcome === 'BREAK_EVEN' ? '0.00 (+/- drift)' : '150.00'}
                    />
                    {outcome === 'BREAK_EVEN' && (
                      <span className="wizard-helper-text">
                        Break-even trades aren&apos;t always $0.00 net — enter +/- drift or 0
                      </span>
                    )}
                  </div>
                )}

                <div className="field">
                  <label className="wizard-section-label" htmlFor="wf-rr">
                    RR (R MULTIPLE)
                  </label>
                  <input
                    id="wf-rr"
                    type="number"
                    step="0.01"
                    className="input wizard-input"
                    value={rMultiple}
                    onChange={(e) => setRMultiple(e.target.value)}
                    placeholder="2.5"
                  />
                </div>
              </div>

              {/* 4. STRATEGY */}
              <div className="field">
                <label className="wizard-section-label" htmlFor="wf-strategy">
                  STRATEGY
                </label>
                <select
                  id="wf-strategy"
                  className="select wizard-input"
                  value={strategyId}
                  onChange={(e) => setStrategyId(e.target.value)}
                >
                  <option value="">— pick a strategy —</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. SESSION */}
              <div className="field">
                <label className="wizard-section-label">
                  <span className="inline-flex-icon">
                    <Globe size={13} aria-hidden="true" />
                    <span>SESSION</span>
                  </span>
                </label>
                <div className="wizard-pill-group">
                  {SESSION_OPTIONS.map((sess) => (
                    <button
                      key={sess.value}
                      type="button"
                      className={`wizard-pill ${tradingSession === sess.value ? 'active' : ''}`}
                      onClick={() => setTradingSession(sess.value)}
                    >
                      {sess.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && mode === 'NO_TRADE' && (
            <div className="form-stack">
              <div className="field">
                <label className="wizard-section-label">
                  ACCOUNTS <span className="wizard-label-hint">(select accounts that stayed flat)</span>
                </label>
                <div className="wizard-pill-group">
                  {activeAccounts.length > 1 && (
                    <button
                      type="button"
                      className={`wizard-pill ${allSelected ? 'active' : ''}`}
                      onClick={toggleAllAccounts}
                    >
                      {allSelected ? (
                        <span className="inline-flex-icon">
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                          <span>All</span>
                        </span>
                      ) : (
                        'All'
                      )}
                    </button>
                  )}
                  {activeAccounts.map((acc) => {
                    const selected = selectedAccountIds.includes(acc.id);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        className={`wizard-pill ${selected ? 'active' : ''}`}
                        onClick={() => toggleAccount(acc.id)}
                      >
                        <span
                          className="wizard-account-dot"
                          style={{ background: getAccountDotColor(acc.accountType) }}
                          aria-hidden="true"
                        />
                        <span>{acc.accountName}</span>
                        {selected && <Check size={12} strokeWidth={2.5} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="wizard-section-label" htmlFor="nt-date">
                    DATE
                  </label>
                  <input
                    id="nt-date"
                    type="date"
                    className="input wizard-input"
                    value={noTradeDate}
                    onChange={(e) => setNoTradeDate(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="wizard-section-label" htmlFor="nt-sitout">
                    WAS SITTING OUT THE RIGHT CALL?
                  </label>
                  <select
                    id="nt-sitout"
                    className="select wizard-input"
                    value={sitOutAssessment}
                    onChange={(e) => setSitOutAssessment(e.target.value)}
                  >
                    {SIT_OUT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label">WHY DIDN&apos;T YOU TRADE?</label>
                <div className="wizard-pill-group">
                  {NO_TRADE_REASON_PILLS.map((pill) => {
                    const active = noTradeReasons.includes(pill.value);
                    return (
                      <button
                        key={pill.value}
                        type="button"
                        className={`wizard-pill ${active ? 'active' : ''}`}
                        onClick={() =>
                          toggleMultiItem(noTradeReasons, setNoTradeReasons, pill.value)
                        }
                      >
                        <span className="inline-flex-icon">
                          <pill.Icon size={13} aria-hidden="true" />
                          <span>{pill.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 2 ================= */}
          {step === 2 && mode === 'TRADE' && (
            <div className="form-stack">
              {/* 1. TRADE GRADE F -> S */}
              <div className="field">
                <label className="wizard-section-label">TRADE GRADE · F → S</label>
                <div className="wizard-grade-grid">
                  {GRADE_OPTIONS.map((g) => {
                    const active = tradeGrade === g.grade;
                    return (
                      <button
                        key={g.grade}
                        type="button"
                        className={`wizard-grade-card ${active ? 'active' : ''}`}
                        onClick={() => setTradeGrade(g.grade)}
                      >
                        {active && (
                          <span className="wizard-grade-emoji" aria-hidden="true">
                            <g.Icon size={13} />
                          </span>
                        )}
                        <span className="wizard-grade-letter">{g.grade}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="wizard-grade-caption">
                  <strong>
                    <span className="inline-flex-icon">
                      <span>{activeGradeObj.grade}:</span>
                      <activeGradeObj.Icon size={13} aria-hidden="true" />
                      <span>{activeGradeObj.caption}</span>
                    </span>
                  </strong>
                </div>
              </div>

              {/* 2. CONFIDENCE GOING IN (0 to 100 Slider) */}
              <div className="wizard-confidence-card">
                <div className="wizard-confidence-top">
                  <div>
                    <label className="wizard-section-label" htmlFor="wf-confidence">
                      CONFIDENCE GOING IN
                    </label>
                    <p className="wizard-helper-text">{confidenceMeta.subtitle}</p>
                  </div>
                  <div className="wizard-confidence-readout">
                    <span className="wizard-confidence-score mono-num">
                      {entryConfidence}/100
                    </span>
                    <span className="wizard-confidence-badge">{confidenceMeta.label}</span>
                  </div>
                </div>
                <input
                  id="wf-confidence"
                  type="range"
                  min="0"
                  max="100"
                  value={entryConfidence}
                  onChange={(e) => setEntryConfidence(Number(e.target.value))}
                  className="wizard-confidence-slider"
                />
              </div>

              {/* 3. HOW DID YOU FEEL? */}
              <div className="field">
                <label className="wizard-section-label">HOW DID YOU FEEL?</label>
                <div className="wizard-pill-group">
                  {EMOTION_PILLS.map((em) => {
                    const active = selectedEmotions.includes(em.value);
                    return (
                      <button
                        key={em.value}
                        type="button"
                        className={`wizard-pill ${active ? 'active' : ''}`}
                        onClick={() =>
                          toggleMultiItem(selectedEmotions, setSelectedEmotions, em.value)
                        }
                      >
                        {em.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ marginTop: '0.65rem' }}>
                  <button
                    type="button"
                    className={`wizard-rule-break-pill ${brokeRule ? 'active' : ''}`}
                    onClick={() => setBrokeRule((prev) => !prev)}
                  >
                    <span className="inline-flex-icon">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>I broke a rule</span>
                    </span>
                  </button>
                </div>

                {activeTradingRules.length > 0 && (
                  <div className="wizard-rules-reminder">
                    <span className="wizard-section-label">YOUR ACTIVE DISCIPLINE RULES</span>
                    <ul className="wizard-rules-list">
                      {activeTradingRules.slice(0, 5).map((r) => (
                        <li key={r.id || r.text}>{r.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* 4. NOTES */}
              <div className="field">
                <label className="wizard-section-label" htmlFor="wf-notes">
                  NOTES
                </label>
                <textarea
                  id="wf-notes"
                  className="textarea wizard-input"
                  value={tradeNotes}
                  onChange={(e) => setTradeNotes(e.target.value)}
                  placeholder="Setup confluence, execution thoughts, and mindset notes..."
                />
              </div>
            </div>
          )}

          {step === 2 && mode === 'NO_TRADE' && (
            <div className="form-stack">
              <div className="field">
                <label className="wizard-section-label">HOW DID THE DAY FEEL?</label>
                <div className="wizard-pill-group">
                  {EMOTION_PILLS.map((em) => {
                    const active = noTradeEmotions.includes(em.value);
                    return (
                      <button
                        key={em.value}
                        type="button"
                        className={`wizard-pill ${active ? 'active' : ''}`}
                        onClick={() =>
                          toggleMultiItem(noTradeEmotions, setNoTradeEmotions, em.value)
                        }
                      >
                        {em.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field">
                <label className="wizard-section-label" htmlFor="nt-notes">
                  NOTES
                </label>
                <textarea
                  id="nt-notes"
                  className="textarea wizard-input"
                  style={{ minHeight: '140px' }}
                  value={noTradeNotes}
                  onChange={(e) => setNoTradeNotes(e.target.value)}
                  placeholder="Daily reflections, market structure observations, and why staying flat protected capital..."
                />
              </div>
            </div>
          )}

          {/* ================= STEP 3: SCREENSHOTS ================= */}
          {step === 3 && (
            <div className="form-stack">
              <div
                className={`wizard-dropzone ${dragActive ? 'drag-active' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  appendScreenshotFiles(e.dataTransfer.files);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <div className="wizard-dropzone-icon" aria-hidden="true">
                  <Camera size={24} />
                </div>
                <div className="wizard-dropzone-title">
                  Drop your TradingView charts here or click to upload
                </div>
                <div className="wizard-dropzone-sub">
                  PNG / JPG / WEBP · Add as many charts as you need
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    appendScreenshotFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {queuedScreenshots.length > 0 && (
                <div>
                  <div className="wizard-section-label" style={{ marginBottom: '0.5rem' }}>
                    READY TO UPLOAD ({queuedScreenshots.length})
                  </div>
                  <div className="wizard-shots-grid">
                    {queuedScreenshots.map((item) => (
                      <div key={item.id} className="wizard-shot-card">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="wizard-shot-thumb"
                        />
                        <button
                          type="button"
                          className="wizard-shot-remove"
                          onClick={() => removeQueuedScreenshot(item.id)}
                          aria-label={`Remove ${item.file.name}`}
                        >
                          ×
                        </button>
                        <div className="wizard-shot-meta">
                          <span className="wizard-shot-name" title={item.file.name}>
                            {item.file.name}
                          </span>
                          {mode === 'TRADE' && (
                            <select
                              className="select wizard-shot-cat"
                              value={item.category}
                              onChange={(e) =>
                                updateQueuedScreenshotCategory(item.id, e.target.value)
                              }
                            >
                              {SCREENSHOT_CATEGORIES.map((c) => (
                                <option key={c.value} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isEditing && existingScreenshots.length > 0 && (
                <div>
                  <div className="wizard-section-label" style={{ marginBottom: '0.5rem' }}>
                    EXISTING SCREENSHOTS ({existingScreenshots.length})
                  </div>
                  <div className="wizard-shots-grid">
                    {existingScreenshots.map((shot) => (
                      <div key={shot.id} className="wizard-shot-card">
                        <AuthenticatedImage
                          src={shot.fileUrl}
                          alt={shot.caption || shot.category}
                          className="wizard-shot-thumb"
                        />
                        <button
                          type="button"
                          className="wizard-shot-remove"
                          onClick={() => handleDeleteExistingScreenshot(shot.id)}
                          aria-label="Delete existing screenshot"
                        >
                          ×
                        </button>
                        <div className="wizard-shot-meta">
                          <span className="wizard-shot-name">{shot.category}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= STEP 4: REVIEW ================= */}
          {step === 4 && mode === 'TRADE' && (
            <div className="form-stack">
              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>1. Trade Details</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 1)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <div className="wizard-review-grid">
                  <div>
                    <span className="muted">Accounts</span>
                    <div>
                      <strong>
                        {selectedAccountObjects.map((a) => a.accountName).join(', ') || '—'}
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Date</span>
                    <div>
                      <strong>{tradeDate}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Symbol &amp; Direction</span>
                    <div className="actions-row" style={{ gap: '0.4rem' }}>
                      {pair && <SymbolIcon symbol={pair} size={18} />}
                      <strong>
                        {pair || '—'} · {position === 'BUY' ? 'Long (BUY)' : 'Short (SELL)'}
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Outcome &amp; Net</span>
                    <div>
                      <strong
                        className={`mono-num ${
                          outcome === 'WIN'
                            ? 'text-positive'
                            : outcome === 'LOSS'
                              ? 'text-negative'
                              : ''
                        }`}
                      >
                        {outcome} · {signedNetPreview}
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">RR (R Multiple)</span>
                    <div>
                      <strong className="mono-num">{rMultiple ? `${rMultiple}R` : '—'}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Strategy / Session</span>
                    <div>
                      <strong>
                        {selectedStrategyName} · {selectedSessionLabel}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>2. Psychology</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 2)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <div className="wizard-review-grid">
                  <div>
                    <span className="muted">Grade</span>
                    <div>
                      <strong>
                        <span className="inline-flex-icon">
                          <span>{activeGradeObj.grade} (</span>
                          <activeGradeObj.Icon size={13} aria-hidden="true" />
                          <span>{activeGradeObj.caption})</span>
                        </span>
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Confidence</span>
                    <div>
                      <strong>
                        {entryConfidence}/100 ({confidenceMeta.label})
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Emotions</span>
                    <div>
                      <strong>
                        {selectedEmotions.length > 0 ? selectedEmotions.join(', ') : 'None selected'}
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Rule Adherence</span>
                    <div>
                      <strong className={brokeRule ? 'text-negative' : 'text-positive'}>
                        {brokeRule ? (
                          <span className="inline-flex-icon">
                            <AlertTriangle size={13} aria-hidden="true" />
                            <span>Broke a rule</span>
                          </span>
                        ) : (
                          'Followed rules'
                        )}
                      </strong>
                    </div>
                  </div>
                </div>
                {tradeNotes.trim() && (
                  <p className="muted" style={{ marginTop: '0.65rem', fontSize: '0.86rem' }}>
                    Notes: {tradeNotes}
                  </p>
                )}
              </div>

              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>3. Screenshots</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 3)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <p className="muted" style={{ fontSize: '0.86rem' }}>
                  {queuedScreenshots.length} new chart(s) queued
                  {isEditing ? ` · ${existingScreenshots.length} existing` : ''}.
                </p>
                {queuedScreenshots.length > 0 && (
                  <div className="wizard-review-thumbs">
                    {queuedScreenshots.map((item) => (
                      <img
                        key={item.id}
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="wizard-review-thumb"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && mode === 'NO_TRADE' && (
            <div className="form-stack">
              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>1. No-Trade Details</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 1)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <div className="wizard-review-grid">
                  <div>
                    <span className="muted">Accounts</span>
                    <div>
                      <strong>
                        {selectedAccountObjects.map((a) => a.accountName).join(', ') || '—'}
                      </strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Date</span>
                    <div>
                      <strong>{noTradeDate}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Sit-Out Call</span>
                    <div>
                      <strong>{sitOutAssessment}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="muted">Reasons</span>
                    <div>
                      <strong>
                        {noTradeReasons.length > 0 ? noTradeReasons.join(', ') : 'None selected'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>2. Psychology &amp; Notes</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 2)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <div>
                  <span className="muted">Feelings</span>
                  <div>
                    <strong>
                      {noTradeEmotions.length > 0 ? noTradeEmotions.join(', ') : 'None selected'}
                    </strong>
                  </div>
                </div>
                {noTradeNotes.trim() && (
                  <p className="muted" style={{ marginTop: '0.6rem', fontSize: '0.86rem' }}>
                    Notes: {noTradeNotes}
                  </p>
                )}
              </div>

              <div className="wizard-review-card">
                <div className="wizard-review-head">
                  <strong>3. Screenshots</strong>
                  <button
                    type="button"
                    className="wizard-edit-btn"
                    onClick={(e) => goToStep(e, 3)}
                  >
                    <span className="inline-flex-icon">
                      <Pencil size={12} aria-hidden="true" />
                      <span>Edit</span>
                    </span>
                  </button>
                </div>
                <p className="muted" style={{ fontSize: '0.86rem' }}>
                  {queuedScreenshots.length} chart screenshot(s) queued for upload.
                </p>
                {queuedScreenshots.length > 0 && (
                  <div className="wizard-review-thumbs">
                    {queuedScreenshots.map((item) => (
                      <img
                        key={item.id}
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="wizard-review-thumb"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Wizard Footer */}
        <div className="wizard-footer">
          <div>
            {step > 1 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handlePrevStep}
                disabled={submitting}
              >
                ← Prev
              </button>
            )}
          </div>

          <div className="actions-row">
            {step === 1 && (
              <button
                key="trade-wizard-quick-save"
                type="button"
                className="btn btn-secondary"
                onClick={(e) => handleFinalSave(e, { allowQuick: true })}
                disabled={submitting}
                title="Save immediately with Step 1 fields (BR-005)"
              >
                {submitting
                  ? 'Saving...'
                  : mode === 'NO_TRADE'
                    ? 'Quick Save Sit-Out'
                    : isEditing
                      ? 'Save Changes'
                      : 'Quick Save'}
              </button>
            )}
            {step < 4 ? (
              <button
                key="trade-wizard-next"
                type="button"
                className="btn btn-primary"
                onClick={handleNextStep}
              >
                {step === 1 ? 'Add Psychology & Charts →' : 'Next →'}
              </button>
            ) : (
              <button
                key="trade-wizard-save"
                type="button"
                className="btn btn-primary"
                onClick={handleFinalSave}
                disabled={submitting}
              >
                {submitting
                  ? 'Saving...'
                  : mode === 'NO_TRADE'
                    ? 'Save No-Trade Day'
                    : isEditing
                      ? 'Save Changes'
                      : 'Save Trade'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
