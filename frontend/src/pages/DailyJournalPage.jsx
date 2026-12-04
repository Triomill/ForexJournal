import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Camera,
  Check,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import AuthenticatedImage from '../components/AuthenticatedImage.jsx';
import { NotebookPen } from 'lucide-react';
import { formatCurrencyAmount } from '../utils/formatters.js';

function splitCsv(val) {
  if (!val || !val.trim()) return [];
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function emptyFormState(defaultAccountId, defaultDate) {
  return {
    accountId: defaultAccountId || '',
    journalDate: defaultDate || new Date().toISOString().slice(0, 10),
    isNoTradeDay: false,
    tradingGoals: '',
    marketObservations: '',
    emotions: '',
    performanceReflection: '',
    mistakes: '',
    lessons: '',
    notes: '',
  };
}

export default function DailyJournalPage() {
  const { accounts, selectedAccountId } = useAccounts();
  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status !== 'ARCHIVED'),
    [accounts]
  );
  const [searchParams] = useSearchParams();
  const dateParam = searchParams.get('date');

  const [journals, setJournals] = useState([]);
  const [onlyNoTrade, setOnlyNoTrade] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedId, setSelectedId] = useState(null);
  const [detailJournal, setDetailJournal] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Sheet Mode: 'READ' | 'CREATE' | 'EDIT'
  const [sheetMode, setSheetMode] = useState('READ');
  const [form, setForm] = useState(() =>
    emptyFormState(
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? selectedAccountId : '',
      dateParam
    )
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [uploadFiles, setUploadFiles] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadJournals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.journals.list({
        ...(selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {}),
        isNoTradeDay: onlyNoTrade || undefined,
      });
      setJournals(res.data?.journals || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, onlyNoTrade]);

  useEffect(() => {
    loadJournals();
  }, [loadJournals]);

  useEffect(() => {
    function handleJournalSaved() {
      loadJournals();
    }
    window.addEventListener('forex-journal:journal-saved', handleJournalSaved);
    return () => window.removeEventListener('forex-journal:journal-saved', handleJournalSaved);
  }, [loadJournals]);

  const openDetails = useCallback(async (id) => {
    if (!id) {
      setDetailJournal(null);
      return;
    }
    setSelectedId(id);
    setSheetMode('READ');
    setConfirmDelete(false);
    setLoadingDetail(true);
    try {
      const res = await api.journals.get(id);
      setDetailJournal(res.data?.journal || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  // Auto-select matching ?date= param or first journal entry
  useEffect(() => {
    if (loading) return;
    if (dateParam) {
      const match = journals.find((j) => String(j.journalDate).slice(0, 10) === dateParam);
      if (match) {
        if (selectedId !== match.id) openDetails(match.id);
        return;
      }
      if (activeAccounts.length > 0 && sheetMode !== 'CREATE') {
        const defAcc =
          selectedAccountId !== AGGREGATED_ACCOUNT_MODE
            ? selectedAccountId
            : activeAccounts[0].id;
        setForm(emptyFormState(defAcc, dateParam));
        setSheetMode('CREATE');
        setDetailJournal(null);
        return;
      }
    }
    if (journals.length > 0 && !selectedId && sheetMode === 'READ') {
      openDetails(journals[0].id);
    }
  }, [dateParam, loading, journals, selectedId, openDetails, activeAccounts, selectedAccountId, sheetMode]);

  function startCreate() {
    const defAcc =
      selectedAccountId !== AGGREGATED_ACCOUNT_MODE
        ? selectedAccountId
        : activeAccounts[0]?.id || '';
    setForm(emptyFormState(defAcc, dateParam || new Date().toISOString().slice(0, 10)));
    setFormError(null);
    setSheetMode('CREATE');
  }

  function startEdit(j) {
    setForm({
      accountId: j.accountId,
      journalDate: String(j.journalDate).slice(0, 10),
      isNoTradeDay: Boolean(j.isNoTradeDay),
      tradingGoals: j.tradingGoals || j.goals || '',
      marketObservations: j.marketObservations || '',
      emotions: (j.emotions || []).join(', '),
      performanceReflection: j.performanceReflection || '',
      mistakes: (j.mistakes || []).join(', '),
      lessons: j.lessons || '',
      notes: j.notes || '',
    });
    setFormError(null);
    setSheetMode('EDIT');
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        accountId: form.accountId,
        journalDate: form.journalDate,
        isNoTradeDay: form.isNoTradeDay,
        tradingGoals: form.tradingGoals.trim() || null,
        marketObservations: form.marketObservations.trim() || null,
        emotions: splitCsv(form.emotions),
        performanceReflection: form.performanceReflection.trim() || null,
        mistakes: splitCsv(form.mistakes),
        lessons: form.lessons.trim() || null,
        notes: form.notes.trim() || null,
      };
      let targetId = detailJournal?.id;
      if (sheetMode === 'EDIT' && detailJournal) {
        const res = await api.journals.update(detailJournal.id, payload);
        targetId = res.data?.journal?.id || detailJournal.id;
      } else {
        const res = await api.journals.create(payload);
        targetId = res.data?.journal?.id || null;
      }
      await loadJournals();
      if (targetId) {
        await openDetails(targetId);
      } else {
        setSheetMode('READ');
      }
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadScreenshots(e) {
    e.preventDefault();
    if (!detailJournal || !uploadFiles || uploadFiles.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      for (const file of uploadFiles) {
        fd.append('screenshots', file);
      }
      await api.journals.uploadScreenshots(detailJournal.id, fd);
      setUploadFiles(null);
      await openDetails(detailJournal.id);
      await loadJournals();
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteScreenshot(screenshotId) {
    if (!detailJournal) return;
    await api.journals.deleteScreenshot(detailJournal.id, screenshotId);
    await openDetails(detailJournal.id);
    await loadJournals();
  }

  async function handleDeleteJournal(id) {
    await api.journals.remove(id);
    setConfirmDelete(false);
    setDetailJournal(null);
    setSelectedId(null);
    await loadJournals();
  }

  const filteredJournals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return journals;
    return journals.filter((j) =>
      [
        j.journalDate,
        j.accountName,
        j.tradingGoals,
        j.marketObservations,
        j.performanceReflection,
        j.lessons,
        j.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [journals, searchQuery]);

  const noTradeCount = journals.filter((j) => j.isNoTradeDay).length;

  return (
    <div className="dj-notebook-shell">
      {/* Left Chronological Timeline Rail */}
      <aside className="dj-rail" aria-label="Daily journal entries">
        <div className="dj-rail-head">
          <div>
            <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
              Reflective Notebook
            </span>
            <h2 className="fx-editorial" style={{ fontSize: '1.25rem', marginTop: 2 }}>
              Session Log
            </h2>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={startCreate}>
            <Plus size={14} />
            <span>New</span>
          </button>
        </div>

        <div className="dj-rail-filters">
          <div className="ledger-search-wrap" style={{ width: '100%' }}>
            <Search size={13} className="ledger-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="ledger-search-input"
              style={{ width: '100%' }}
              placeholder="Search notes, thesis, date…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="seg-control" style={{ width: '100%' }} role="tablist" aria-label="Filter journal days">
            {[
              { value: '', label: `All (${journals.length})` },
              { value: 'true', label: `Sit-Outs (${noTradeCount})` },
              { value: 'false', label: 'Active' },
            ].map((opt) => (
              <button
                key={opt.value || 'ALL'}
                type="button"
                role="tab"
                style={{ flex: 1 }}
                aria-selected={onlyNoTrade === opt.value}
                className={`seg-btn ${onlyNoTrade === opt.value ? 'active' : ''}`}
                onClick={() => setOnlyNoTrade(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="desk-alert error">{error}</div>}

        <div className="dj-rail-list">
          {loading ? (
            <div className="muted" style={{ padding: 16, fontSize: '0.8rem' }}>
              Loading entries…
            </div>
          ) : filteredJournals.length === 0 ? (
            <div className="muted" style={{ padding: 16, fontSize: '0.8rem', textAlign: 'center' }}>
              No matching journal days.
            </div>
          ) : (
            filteredJournals.map((j) => {
              const isActive = detailJournal?.id === j.id && sheetMode !== 'CREATE';
              return (
                <button
                  key={j.id}
                  type="button"
                  className={`dj-rail-item ${isActive ? 'active' : ''}`}
                  onClick={() => openDetails(j.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong className="mono-num" style={{ fontSize: '0.82rem' }}>
                      {String(j.journalDate).slice(0, 10)}
                    </strong>
                    {j.isNoTradeDay ? (
                      <span className="tag tag-caution">Sit-Out</span>
                    ) : (
                      <span className="tag">Session</span>
                    )}
                  </div>
                  <div className="muted" style={{ fontSize: '0.73rem', marginTop: 3 }}>
                    {j.accountName}
                  </div>
                  {(j.tradingGoals || j.marketObservations) && (
                    <p className="dj-rail-excerpt">
                      {j.tradingGoals || j.marketObservations}
                    </p>
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Open Editorial Notebook Spread */}
      <section className="dj-spread fx-zone-editorial fx-grain" aria-label="Journal notebook sheet">
        {sheetMode === 'CREATE' || sheetMode === 'EDIT' ? (
          <form onSubmit={handleSave} className="dj-sheet-form">
            <div className="dj-spread-head">
              <div>
                <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                  {sheetMode === 'EDIT' ? 'Editing Entry' : 'New Notebook Entry'}
                </span>
                <h3 className="fx-editorial" style={{ fontSize: '1.5rem', marginTop: 4 }}>
                  {form.journalDate || 'Select Date'}
                </h3>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSheetMode('READ')}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                  <Check size={14} />
                  <span>{saving ? 'Saving…' : 'Save Sheet'}</span>
                </button>
              </div>
            </div>

            {formError && <div className="desk-alert error">{formError}</div>}

            <div className="form-grid">
              <div className="field">
                <label>Trading Account *</label>
                <select
                  className="select"
                  required
                  disabled={sheetMode === 'EDIT'}
                  value={form.accountId}
                  onChange={(e) => setForm((p) => ({ ...p, accountId: e.target.value }))}
                >
                  <option value="">Select account...</option>
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountName} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Session Date *</label>
                <input
                  type="date"
                  className="input mono-num"
                  required
                  value={form.journalDate}
                  onChange={(e) => setForm((p) => ({ ...p, journalDate: e.target.value }))}
                />
              </div>
            </div>

            <label className="checkbox-row" style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border-hairline)', background: 'var(--bg-surface)' }}>
              <input
                type="checkbox"
                checked={form.isNoTradeDay}
                onChange={(e) => setForm((p) => ({ ...p, isNoTradeDay: e.target.checked }))}
              />
              <span>Mark as a disciplined No-Trade Day</span>
            </label>

            <div className="field">
              <label>Pre-Market Thesis &amp; Trading Goals</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Key liquidity levels, HTF bias, and session boundaries..."
                value={form.tradingGoals}
                onChange={(e) => setForm((p) => ({ ...p, tradingGoals: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Market Observations</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Price delivery, volatility conditions, session behavior..."
                value={form.marketObservations}
                onChange={(e) => setForm((p) => ({ ...p, marketObservations: e.target.value }))}
              />
            </div>

            <div className="field">
              <label>Performance Reflection</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Execution quality, patience, and adherence to plan..."
                value={form.performanceReflection}
                onChange={(e) =>
                  setForm((p) => ({ ...p, performanceReflection: e.target.value }))
                }
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Emotions (comma-separated)</label>
                <input
                  className="input"
                  value={form.emotions}
                  onChange={(e) => setForm((p) => ({ ...p, emotions: e.target.value }))}
                  placeholder="Calm, Patient, Focused"
                />
              </div>
              <div className="field">
                <label>Mistakes (comma-separated)</label>
                <input
                  className="input"
                  value={form.mistakes}
                  onChange={(e) => setForm((p) => ({ ...p, mistakes: e.target.value }))}
                  placeholder="FOMO, Over-sized"
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label>Key Lessons</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={form.lessons}
                  onChange={(e) => setForm((p) => ({ ...p, lessons: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Additional Notes</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </div>
            </div>
          </form>
        ) : loadingDetail ? (
          <div className="desk-empty" style={{ minHeight: 360 }}>
            <div className="desk-empty-desc">Opening notebook sheet…</div>
          </div>
        ) : !detailJournal ? (
          <div className="desk-empty" style={{ minHeight: 380 }}>
            <div className="desk-empty-icon">
              <NotebookPen size={18} />
            </div>
            <div className="desk-empty-title">Your Daily Trading Journal</div>
            <div className="desk-empty-desc">
              Select a session date on the left or create a new journal entry to log pre-market
              plans, reflections, and disciplined no-trade days.
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={startCreate}>
              + Write Today&apos;s Entry
            </button>
          </div>
        ) : (
          <div className="dj-sheet-read">
            <div className="dj-spread-head">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
                    {detailJournal.accountName}
                  </span>
                  {detailJournal.isNoTradeDay ? (
                    <span className="tag tag-caution">Disciplined Sit-Out</span>
                  ) : (
                    <span className="tag tag-profit">Active Session</span>
                  )}
                </div>
                <h2 className="fx-editorial" style={{ fontSize: '1.85rem', marginTop: 4 }}>
                  {new Date(`${String(detailJournal.journalDate).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    timeZone: 'UTC',
                  })}
                </h2>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => startEdit(detailJournal)}
                >
                  <Pencil size={13} />
                  <span>Edit Sheet</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {confirmDelete && (
              <div className="desk-alert error" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Delete this daily journal entry permanently?</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteJournal(detailJournal.id)}>
                    Confirm Delete
                  </button>
                </div>
              </div>
            )}

            <div className="dj-editorial-flow">
              <div className="dj-editorial-entry fx-ruled-paper">
                <span className="label-kicker" style={{ color: 'var(--mod-journal)' }}>
                  Pre-Market Thesis &amp; Goals
                </span>
                <p>{detailJournal.tradingGoals || detailJournal.goals || 'No pre-market thesis recorded.'}</p>
              </div>

              <div className="dj-editorial-entry fx-ruled-paper">
                <span className="label-kicker" style={{ color: 'var(--mod-journal)' }}>
                  Market Observations
                </span>
                <p>{detailJournal.marketObservations || 'No session observations recorded.'}</p>
              </div>

              <div className="dj-editorial-entry">
                <span className="label-kicker">Performance Reflection</span>
                <p>{detailJournal.performanceReflection || 'No reflection recorded.'}</p>
              </div>

              <div className="dj-editorial-entry">
                <span className="label-kicker">Lessons &amp; Notes</span>
                <p>
                  {detailJournal.lessons || detailJournal.notes
                    ? [detailJournal.lessons, detailJournal.notes].filter(Boolean).join('\n\n')
                    : 'No lessons recorded.'}
                </p>
              </div>
            </div>

            {(detailJournal.emotions?.length > 0 || detailJournal.mistakes?.length > 0) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(detailJournal.emotions || []).map((em) => (
                  <span key={em} className="tag tag-info">{em}</span>
                ))}
                {(detailJournal.mistakes || []).map((mk) => (
                  <span key={mk} className="tag tag-loss">{mk}</span>
                ))}
              </div>
            )}

            {detailJournal.trades?.length > 0 && (
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-hairline)' }}>
                <div className="label-kicker" style={{ marginBottom: 8 }}>
                  Trades Recorded on This Day ({detailJournal.trades.length})
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {detailJournal.trades.map((t) => {
                    const num = t.net_result !== null ? Number(t.net_result) : null;
                    const cls = num === null ? '' : num > 0 ? 'tag-profit' : num < 0 ? 'tag-loss' : '';
                    return (
                      <Link key={t.id} to="/journal" className={`tag mono-num ${cls}`} style={{ textDecoration: 'none' }}>
                        {t.pair} {t.position} ·{' '}
                        {t.net_result !== null
                          ? formatCurrencyAmount(t.net_result, detailJournal.currency)
                          : 'Open'}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                <span className="label-kicker" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Camera size={13} />
                  <span>Chart Markups &amp; Snapshots ({detailJournal.screenshots?.length || 0})</span>
                </span>
              </div>

              {detailJournal.screenshots?.length > 0 && (
                <div className="screenshot-grid" style={{ marginBottom: 14 }}>
                  {detailJournal.screenshots.map((shot) => (
                    <div key={shot.id} className="screenshot-card">
                      <AuthenticatedImage
                        src={`/api/journals/${detailJournal.id}/screenshots/${shot.id}/file`}
                        alt={shot.caption || 'Journal screenshot'}
                      />
                      <div style={{ padding: 6 }}>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ width: '100%' }}
                          onClick={() => handleDeleteScreenshot(shot.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form className="dj-upload-drop" onSubmit={handleUploadScreenshots}>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="input"
                  style={{ flex: 1, minWidth: 220 }}
                  onChange={(e) => setUploadFiles(e.target.files)}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={uploading}>
                  {uploading ? 'Uploading…' : 'Attach Chart(s)'}
                </button>
              </form>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
