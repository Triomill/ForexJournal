import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Check,
  FileText,
  Image as ImageIcon,
  Landmark,
  ScrollText,
  Sparkles,
  Target,
  Trophy,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import BrandLogo from '../BrandLogo.jsx';
import { formatAccountTypeLabel, getStatusBadgeClass } from '../../utils/formatters.js';

const ACHIEVEMENT_TYPES = [
  { id: 'PHASE_1_PASSED', label: 'Phase 1 Passed', Icon: Target, tone: 'sky', scope: 'PROP' },
  { id: 'PHASE_2_PASSED', label: 'Phase 2 Passed', Icon: Zap, tone: 'cyan', scope: 'PROP' },
  {
    id: 'PAYOUT_WITHDRAWAL',
    label: 'Prop Payout',
    Icon: Banknote,
    tone: 'emerald',
    scope: 'PROP',
    hasAmount: true,
  },
  {
    id: 'REAL_WITHDRAWAL',
    label: 'Live Withdrawal',
    Icon: Landmark,
    tone: 'violet',
    scope: 'LIVE',
    hasAmount: true,
  },
  { id: 'CERTIFICATE', label: 'Official Certificate', Icon: ScrollText, tone: 'sky', scope: 'BOTH' },
];

function getAccountName(acc) {
  return acc?.accountName || acc?.name || 'Unnamed Account';
}

function getAccountFirm(acc) {
  return acc?.brokerOrFirmName || acc?.brokerOrFirm || acc?.propFirmRules?.propFirmName || '';
}

function getAccountLogoKey(acc) {
  const firm = getAccountFirm(acc);
  if (firm) return firm;
  return acc?.accountType === 'LIVE' || acc?.accountType === 'DEMO'
    ? 'LIVE_ACCOUNT'
    : 'PROP_ACCOUNT';
}

function isPropType(accountType) {
  return accountType === 'PROP_CHALLENGE' || accountType === 'PROP_FUNDED';
}

function isLiveType(accountType) {
  return accountType === 'LIVE' || accountType === 'DEMO';
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function defaultCategoryForContext(acc, accountScope) {
  if (acc) {
    if (isLiveType(acc.accountType)) return 'REAL_WITHDRAWAL';
    if (acc.accountType === 'PROP_FUNDED') return 'PAYOUT_WITHDRAWAL';
    return 'PHASE_1_PASSED';
  }
  if (accountScope === 'LIVE') return 'REAL_WITHDRAWAL';
  return 'PHASE_1_PASSED';
}

export default function AddAchievementModal({
  open,
  accounts = [],
  initialAccountId = '',
  onClose,
  onSave,
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const fileInputRef = useRef(null);

  const [accountScope, setAccountScope] = useState('ALL'); // 'ALL' | 'PROP' | 'LIVE'
  const [accountId, setAccountId] = useState(initialAccountId);
  const [category, setCategory] = useState('PHASE_1_PASSED');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [title, setTitle] = useState('');
  const [amountOrMetric, setAmountOrMetric] = useState('');
  const [achievedDate, setAchievedDate] = useState(todayStr);
  const [notes, setNotes] = useState('');
  const [certFile, setCertFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const preselected = accounts.find((a) => a.id === initialAccountId) || null;
    setAccountScope('ALL');
    setAccountId(initialAccountId || '');
    setCategory(defaultCategoryForContext(preselected, 'ALL'));
    setCategoryTouched(false);
    setTitle('');
    setAmountOrMetric('');
    setAchievedDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setCertFile(null);
    setDragging(false);
    setError('');
  }, [open, initialAccountId, accounts]);

  useEffect(() => {
    if (!certFile || !certFile.type?.startsWith('image/')) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(certFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [certFile]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const sortedAccounts = useMemo(() => {
    return [...accounts].sort((a, b) => {
      const aArchived = a.status === 'ARCHIVED' ? 1 : 0;
      const bArchived = b.status === 'ARCHIVED' ? 1 : 0;
      if (aArchived !== bArchived) return aArchived - bArchived;
      return getAccountName(a).localeCompare(getAccountName(b));
    });
  }, [accounts]);

  const visibleAccounts = useMemo(() => {
    if (accountScope === 'PROP') {
      return sortedAccounts.filter((a) => isPropType(a.accountType));
    }
    if (accountScope === 'LIVE') {
      return sortedAccounts.filter((a) => isLiveType(a.accountType));
    }
    return sortedAccounts;
  }, [sortedAccounts, accountScope]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const effectiveMilestoneScope = useMemo(() => {
    if (selectedAccount) {
      if (isLiveType(selectedAccount.accountType)) return 'LIVE';
      if (selectedAccount.propFirmRules?.challengeType === 'INSTANT') return 'PROP_INSTANT';
      return 'PROP';
    }
    if (accountScope === 'LIVE') return 'LIVE';
    if (accountScope === 'PROP') return 'PROP';
    return 'ALL';
  }, [selectedAccount, accountScope]);

  const visibleMilestoneTypes = useMemo(() => {
    if (effectiveMilestoneScope === 'LIVE') {
      return ACHIEVEMENT_TYPES.filter((t) => t.scope === 'LIVE' || t.scope === 'BOTH');
    }
    if (effectiveMilestoneScope === 'PROP_INSTANT') {
      return ACHIEVEMENT_TYPES.filter(
        (t) => t.id === 'PAYOUT_WITHDRAWAL' || t.scope === 'BOTH'
      );
    }
    if (effectiveMilestoneScope === 'PROP') {
      return ACHIEVEMENT_TYPES.filter((t) => t.scope === 'PROP' || t.scope === 'BOTH');
    }
    return ACHIEVEMENT_TYPES;
  }, [effectiveMilestoneScope]);

  useEffect(() => {
    if (!visibleMilestoneTypes.some((t) => t.id === category)) {
      const nextDefault = defaultCategoryForContext(selectedAccount, accountScope);
      const validNext = visibleMilestoneTypes.some((t) => t.id === nextDefault)
        ? nextDefault
        : visibleMilestoneTypes[0]?.id || 'CERTIFICATE';
      setCategory(validNext);
      setCategoryTouched(false);
    }
  }, [visibleMilestoneTypes, category, selectedAccount, accountScope]);

  const activeCategoryMeta = useMemo(
    () => ACHIEVEMENT_TYPES.find((t) => t.id === category) || ACHIEVEMENT_TYPES[0],
    [category]
  );
  const isCashoutCategory = Boolean(activeCategoryMeta?.hasAmount);

  const hasPropAccounts = sortedAccounts.some((a) => isPropType(a.accountType));
  const hasLiveAccounts = sortedAccounts.some((a) => isLiveType(a.accountType));

  if (!open) return null;

  function handleScopeChange(nextScope) {
    setAccountScope(nextScope);
    if (nextScope === 'PROP' && selectedAccount && !isPropType(selectedAccount.accountType)) {
      const firstProp = sortedAccounts.find((a) => isPropType(a.accountType)) || null;
      handleSelectAccount(firstProp, nextScope);
    } else if (nextScope === 'LIVE' && selectedAccount && !isLiveType(selectedAccount.accountType)) {
      const firstLive = sortedAccounts.find((a) => isLiveType(a.accountType)) || null;
      handleSelectAccount(firstLive, nextScope);
    }
  }

  function handleSelectAccount(nextAcc, scopeOverride = accountScope) {
    if (!nextAcc) {
      setAccountId('');
      if (!categoryTouched) {
        setCategory(defaultCategoryForContext(null, scopeOverride));
      }
      return;
    }
    setAccountId(nextAcc.id);
    if (!categoryTouched) {
      setCategory(defaultCategoryForContext(nextAcc, scopeOverride));
    }
  }

  function handleAttachFile(file) {
    if (!file) return;
    setError('');
    setCertFile(file);
  }

  function getTitlePlaceholder() {
    const defaultExampleAcc = effectiveMilestoneScope === 'LIVE' ? 'Exness Live' : 'FTMO 100k';
    const accLabel = selectedAccount ? getAccountName(selectedAccount) : defaultExampleAcc;
    return `e.g. ${activeCategoryMeta?.label || 'Achievement'} — ${accLabel}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter an achievement title.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const numericAmount = Number(String(amountOrMetric).replace(/[^0-9.-]/g, ''));
      const resolvedFirm = selectedAccount ? getAccountFirm(selectedAccount) || null : null;
      const resolvedAmount =
        isCashoutCategory && amountOrMetric.trim() && Number.isFinite(numericAmount)
          ? String(numericAmount)
          : null;

      await onSave({
        accountId: accountId || null,
        title: title.trim(),
        category,
        firmName: resolvedFirm,
        amount: resolvedAmount,
        notes: notes.trim() || null,
        achievedAt: achievedDate ? `${achievedDate}T12:00:00.000Z` : null,
        certFile,
      });
    } catch (err) {
      setError(err.message || 'Could not save achievement.');
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
  }

  const isPdfFile = certFile?.type === 'application/pdf';
  const amountLabel =
    category === 'REAL_WITHDRAWAL' ? 'Withdrawal Amount' : 'Net Payout Amount';

  return (
    <div
      className="modal-backdrop ach-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Archive Achievement Certificate"
      onClick={() => !submitting && onClose()}
    >
      <div className="modal-panel ach-add-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ach-add-modal-header">
          <div className="ach-add-modal-title-row">
            <div className="ach-modal-emblem" aria-hidden="true">
              <Trophy size={22} />
            </div>
            <div>
              <h2 className="ach-add-modal-title">Archive Achievement Certificate</h2>
              <p className="muted ach-add-modal-sub">
                Link a verified milestone to one of your Prop or Live accounts and frame the proof.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ach-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="ach-add-form">
          {/* Step 1: Visual Account Picker */}
          <section className="ach-modal-section">
            <div className="ach-modal-section-head">
              <span className="ach-modal-section-label">1. Select Account (Prop or Live)</span>
              {(hasPropAccounts || hasLiveAccounts) && (
                <div className="ach-scope-pills" role="group" aria-label="Filter account list">
                  {[
                    { id: 'ALL', label: `All (${sortedAccounts.length})` },
                    ...(hasPropAccounts ? [{ id: 'PROP', label: 'Prop' }] : []),
                    ...(hasLiveAccounts ? [{ id: 'LIVE', label: 'Live' }] : []),
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`ach-scope-pill${accountScope === s.id ? ' active' : ''}`}
                      onClick={() => handleScopeChange(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ach-account-picker-grid" role="radiogroup" aria-label="Accounts">
              {visibleAccounts.map((acc, idx) => {
                const isSelected = accountId === acc.id;
                const firm = getAccountFirm(acc);
                const accName = getAccountName(acc);
                const isProp = isPropType(acc.accountType);

                return (
                  <button
                    key={`${accountScope}-${acc.id}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`ach-account-option ach-stagger-in${isSelected ? ' is-selected' : ''}`}
                    style={{ '--stagger-i': idx }}
                    onClick={() => handleSelectAccount(isSelected ? null : acc)}
                  >
                    <div className="ach-account-option-logo">
                      <BrandLogo name={getAccountLogoKey(acc)} size={24} />
                    </div>
                    <div className="ach-account-option-body">
                      <div className="ach-account-option-top">
                        <strong className="ach-account-option-name" title={accName}>
                          {accName}
                        </strong>
                        <span className={`ach-option-check${isSelected ? ' is-visible' : ''}`} aria-hidden="true">
                          <Check size={13} strokeWidth={2.5} />
                        </span>
                      </div>
                      <div className="ach-account-option-meta">
                        <span className={`ach-type-tag ${isProp ? 'is-prop' : 'is-live'}`}>
                          {acc.propFirmRules?.challengeType === 'INSTANT' ? (
                            <span className="inline-flex-icon">
                              <Zap size={12} aria-hidden="true" />
                              <span>Instant Funded</span>
                            </span>
                          ) : (
                            formatAccountTypeLabel(acc.accountType)
                          )}
                        </span>
                        {firm && <span className="muted ach-firm-truncate">{firm}</span>}
                        {acc.status && acc.status !== 'ACTIVE' && (
                          <span className={`badge ${getStatusBadgeClass(acc.status)}`}>
                            {acc.status}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                role="radio"
                aria-checked={accountId === ''}
                className={`ach-account-option is-standalone${accountId === '' ? ' is-selected' : ''}`}
                onClick={() => handleSelectAccount(null)}
              >
                <div className="ach-account-option-logo" aria-hidden="true">
                  <Sparkles size={16} />
                </div>
                <div className="ach-account-option-body">
                  <div className="ach-account-option-top">
                    <strong className="ach-account-option-name">Standalone Certificate</strong>
                    <span className={`ach-option-check${accountId === '' ? ' is-visible' : ''}`} aria-hidden="true">
                      <Check size={13} strokeWidth={2.5} />
                    </span>
                  </div>
                  <div className="ach-account-option-meta">
                    <span className="muted">Not tied to a specific account</span>
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Step 2: Achievement Type Pills */}
          <section className="ach-modal-section">
            <div className="ach-modal-section-head">
              <span className="ach-modal-section-label">2. Milestone Type</span>
              <span className="ach-context-chip" key={effectiveMilestoneScope}>
                {selectedAccount
                  ? `${getAccountName(selectedAccount)} · ${
                      selectedAccount.propFirmRules?.challengeType === 'INSTANT'
                        ? 'Instant Funded'
                        : formatAccountTypeLabel(selectedAccount.accountType)
                    }`
                  : accountScope === 'LIVE'
                    ? 'Live / Real Milestones'
                    : accountScope === 'PROP'
                      ? 'Prop Firm Milestones'
                      : 'All Milestones'}
              </span>
            </div>
            <div className="ach-type-pill-grid" key={`pills-${effectiveMilestoneScope}`}>
              {visibleMilestoneTypes.map((t, idx) => {
                const active = category === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`ach-type-pill ach-stagger-in tone-${t.tone}${active ? ' is-active' : ''}`}
                    style={{ '--stagger-i': idx }}
                    onClick={() => {
                      setCategory(t.id);
                      setCategoryTouched(true);
                    }}
                  >
                    <span aria-hidden="true">
                      <t.Icon size={15} />
                    </span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 3: Details */}
          <section className="ach-modal-section">
            <div className="ach-modal-fields">
              <div className="field">
                <label htmlFor="ach-title-input">Achievement Title *</label>
                <input
                  id="ach-title-input"
                  type="text"
                  className="input"
                  placeholder={getTitlePlaceholder()}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              {/* Smooth animated Amount + Date row */}
              <div className={`ach-amount-date-row${isCashoutCategory ? ' has-amount' : ''}`}>
                <div
                  className={`ach-amount-collapsible${isCashoutCategory ? ' is-open' : ''}`}
                  aria-hidden={!isCashoutCategory}
                >
                  <div className="ach-amount-collapsible-inner">
                    <div className="field">
                      <label htmlFor="ach-amount-input">
                        {amountLabel}{' '}
                        <span className="muted">
                          ({selectedAccount?.currency || 'USD'} · optional)
                        </span>
                      </label>
                      <input
                        id="ach-amount-input"
                        type="text"
                        className="input mono-num"
                        placeholder="e.g. 2400.00"
                        value={amountOrMetric}
                        onChange={(e) => setAmountOrMetric(e.target.value)}
                        disabled={!isCashoutCategory}
                        tabIndex={isCashoutCategory ? 0 : -1}
                      />
                    </div>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="ach-date-input">Date Achieved</label>
                  <input
                    id="ach-date-input"
                    type="date"
                    className="input ach-date-input"
                    value={achievedDate}
                    onChange={(e) => setAchievedDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Step 4: Aesthetic Drag & Drop Certificate File */}
              <div className="field">
                <label>Official Certificate File (optional)</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAttachFile(file);
                    e.target.value = '';
                  }}
                  style={{ display: 'none' }}
                />

                {certFile ? (
                  <div className="ach-file-preview-card ach-slide-reveal">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Certificate preview"
                        className="ach-file-preview-thumb"
                      />
                    ) : (
                      <div className="ach-file-preview-pdf" aria-hidden="true">
                        {isPdfFile ? <FileText size={20} /> : <ImageIcon size={20} />}
                      </div>
                    )}
                    <div className="ach-file-preview-info">
                      <strong title={certFile.name}>{certFile.name}</strong>
                      <span className="muted">
                        {isPdfFile ? 'PDF Document' : 'Image Certificate'} ·{' '}
                        {formatFileSize(certFile.size)}
                      </span>
                    </div>
                    <div className="actions-row" style={{ gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => setCertFile(null)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    className={`ach-modal-dropzone ach-slide-reveal${dragging ? ' is-dragging' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const file = e.dataTransfer?.files?.[0];
                      if (file) handleAttachFile(file);
                    }}
                  >
                    <span className="ach-modal-dropzone-icon" aria-hidden="true">
                      <Upload size={18} />
                    </span>
                    <div className="ach-modal-dropzone-copy">
                      <strong>
                        {dragging
                          ? 'Drop certificate file here'
                          : 'Click to upload or drag & drop certificate'}
                      </strong>
                      <span className="muted">PNG, JPEG, WebP, or PDF up to 10MB</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="field">
                <label htmlFor="ach-notes-input">Notes (optional)</label>
                <textarea
                  id="ach-notes-input"
                  className="textarea"
                  rows={2}
                  placeholder="Optional reflection on the passed phase, payout, or trading milestone..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </section>

          <div className="ach-add-modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary ach-save-btn" disabled={submitting}>
              {submitting ? 'Archiving...' : 'Archive Achievement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
