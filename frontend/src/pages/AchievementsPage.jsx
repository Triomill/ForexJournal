import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, FileText, Trash2, Trophy } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useAccounts } from '../context/AccountContext.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import AuthenticatedImage from '../components/AuthenticatedImage.jsx';
import { formatMoney } from '../components/analytics/chartUtils.js';
import CertificateModal from '../components/achievements/CertificateModal.jsx';
import AddAchievementModal from '../components/achievements/AddAchievementModal.jsx';
import NetWithdrawalCard from '../components/achievements/NetWithdrawalCard.jsx';
import { formatAccountTypeLabel, formatCurrencyAmount } from '../utils/formatters.js';

const CATEGORY_LABELS = {
  PHASE_1_PASSED: 'Phase 1 Passed',
  PHASE_2_PASSED: 'Phase 2 Passed',
  FUNDED_EARNED: 'Funded Account',
  PAYOUT_WITHDRAWAL: 'Prop Payout',
  REAL_WITHDRAWAL: 'Live Withdrawal',
  HOUSE_MONEY: '100% Recovered',
  DISCIPLINE: 'Discipline',
  CERTIFICATE: 'Certificate',
};

const CATEGORY_BADGES = {
  PHASE_1_PASSED: 'tag-profit',
  PHASE_2_PASSED: 'tag-info',
  FUNDED_EARNED: 'tag-caution',
  PAYOUT_WITHDRAWAL: 'tag-caution',
  REAL_WITHDRAWAL: 'tag-profit',
  HOUSE_MONEY: 'tag-caution',
  DISCIPLINE: 'tag-info',
  CERTIFICATE: 'tag-info',
};

function getCardToneClass(item) {
  if (item.category === 'FUNDED_EARNED') return 'is-funded';
  if (item.category === 'PAYOUT_WITHDRAWAL') return 'is-payout';
  if (item.category === 'PHASE_2_PASSED') return 'is-phase2';
  if (item.category === 'PHASE_1_PASSED') return 'is-phase1';
  if (item.category === 'REAL_WITHDRAWAL' || item.trackGroup === 'REAL') return 'is-real';
  return 'is-cert';
}

function getStorageKey(userId) {
  return `forex_journal_achievements_${userId || 'local'}`;
}

function loadLocalAchievements(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const ROUND_WORDS = [
  '',
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth',
];

function formatRoundLabel(roundNum) {
  const n = Number(roundNum);
  if (!Number.isFinite(n) || n < 1) return '—';
  if (n < ROUND_WORDS.length) return ROUND_WORDS[n];
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function buildWithdrawalBreakdown(timeline = [], byAccount = [], targetType, activeAccountId = '') {
  const byAccId = new Map(byAccount.map((a) => [a.accountId, a]));
  const matchingEntries = timeline.filter((entry) => {
    if (entry.type !== targetType) return false;
    if (activeAccountId && entry.accountId !== activeAccountId) return false;
    return true;
  });

  const grouped = new Map();
  let totalAmount = 0;

  for (const entry of matchingEntries) {
    const amt = Number(entry.amount || 0);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    totalAmount += amt;

    const accObj = entry.accountId ? byAccId.get(entry.accountId) : null;
    const firmName =
      accObj?.firmOrBroker ||
      entry.firmName ||
      (targetType === 'PROP_PAYOUT' ? 'Prop Firm' : 'Live Broker');
    const accountName = accObj?.accountName || entry.accountName || firmName;
    const key = entry.accountId || `src:${firmName}:${accountName}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        accountId: entry.accountId || null,
        accountName,
        firmName,
        currency: accObj?.currency || entry.currency || 'USD',
        total: 0,
        count: 0,
        latestDate: entry.date || '',
        latestMethod: entry.method || '',
      });
    }

    const bucket = grouped.get(key);
    bucket.total += amt;
    bucket.count += 1;
    if ((entry.date || '') >= bucket.latestDate) {
      bucket.latestDate = entry.date || '';
      if (entry.method) bucket.latestMethod = entry.method;
    }
  }

  const sources = [...grouped.values()]
    .sort((a, b) => b.total - a.total || b.count - a.count)
    .map((src) => ({
      ...src,
      sharePercent: totalAmount > 0 ? Math.round((src.total / totalAmount) * 100) : 0,
    }));

  return {
    totalAmount,
    totalCount: matchingEntries.length,
    sources,
  };
}

export default function AchievementsPage() {
  const { user } = useAuth();
  const { accounts: contextAccounts } = useAccounts();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialAccParam = searchParams.get('accountId') || '';
  const [selectedAccountId, setSelectedAccountId] = useState(initialAccParam);

  const [localAchievements, setLocalAchievements] = useState(() => loadLocalAchievements(user?.id));
  const [dbAchievements, setDbAchievements] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const [activeTab, setActiveTab] = useState('VAULT'); // 'VAULT' | 'WITHDRAWALS'
  const [vaultFilter, setVaultFilter] = useState('ALL'); // 'ALL' | 'PHASES' | 'PAYOUTS' | 'REAL'
  const [withdrawalTypeFilter, setWithdrawalTypeFilter] = useState('ALL'); // 'ALL' | 'PROP_PAYOUT' | 'REAL_WITHDRAWAL'
  const [modalOpen, setModalOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const paramId = searchParams.get('accountId') || '';
    setSelectedAccountId(paramId);
  }, [searchParams]);

  function handleSelectAccountFilter(accId) {
    setSelectedAccountId(accId);
    if (accId) {
      setSearchParams({ accountId: accId });
    } else {
      setSearchParams({});
    }
  }

  const refreshAchievements = useCallback(async (syncFirst = true) => {
    if (syncFirst) setSyncing(true);
    try {
      const res = syncFirst ? await api.achievements.sync() : await api.achievements.list();
      const data = res.data || {};
      setDbAchievements(data.achievements || []);
      setAnalytics(data.analytics || null);
    } catch {
      // Preserve UI cleanly
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    setLocalAchievements(loadLocalAchievements(user?.id));
    refreshAchievements(true);
  }, [user?.id, refreshAchievements]);

  useEffect(() => {
    function handleTradeSaved() {
      refreshAchievements(true);
    }
    window.addEventListener('forex-journal:trade-saved', handleTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleTradeSaved);
  }, [refreshAchievements]);

  function persistLocalAchievements(next) {
    setLocalAchievements(next);
    try {
      localStorage.setItem(getStorageKey(user?.id), JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  async function handleQuickAttachFile(achievementId, file) {
    if (!file) return;
    setUploadError('');
    setUploadingId(achievementId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.achievements.uploadCertificate(achievementId, formData);
      await refreshAchievements(false);
    } catch (err) {
      setUploadError(err.message || 'Could not upload certificate file.');
    } finally {
      setUploadingId(null);
      setDragOverId(null);
    }
  }

  async function handleSaveCustomAchievement(payload) {
    setUploadError('');
    const { certFile, ...createPayload } = payload;

    const res = await api.achievements.create(createPayload);
    const createdId = res.data?.achievement?.id;
    if (createdId && certFile) {
      const fd = new FormData();
      fd.append('file', certFile);
      await api.achievements.uploadCertificate(createdId, fd);
    }

    await refreshAchievements(false);
    setModalOpen(false);
  }

  async function handleDeleteItem(item) {
    if (item.source === 'DB') {
      try {
        await api.achievements.remove(item.id);
        await refreshAchievements(false);
      } catch (err) {
        setUploadError(err.message || 'Delete failed.');
      }
      return;
    }
    persistLocalAchievements(localAchievements.filter((a) => a.id !== item.id));
  }

  const allRecords = useMemo(() => {
    const mappedDb = dbAchievements.map((item) => {
      const isProp =
        item.accountType === 'PROP_CHALLENGE' ||
        item.accountType === 'PROP_FUNDED' ||
        item.category?.startsWith('PHASE_') ||
        item.category === 'FUNDED_EARNED' ||
        item.category === 'PAYOUT_WITHDRAWAL' ||
        item.badgeKey?.startsWith('PROP_');
      const isReal =
        item.accountType === 'LIVE' ||
        item.accountType === 'DEMO' ||
        item.category === 'REAL_WITHDRAWAL' ||
        item.category === 'HOUSE_MONEY' ||
        item.badgeKey?.startsWith('REAL_');

      return {
        id: item.id,
        source: 'DB',
        accountId: item.accountId || null,
        accountName: item.accountName || null,
        accountType: item.accountType || null,
        phaseLabel: item.phaseLabel || null,
        trackGroup: isProp ? 'PROP' : isReal ? 'REAL' : 'GENERAL',
        badgeKey: item.badgeKey,
        title: item.title,
        category: item.category,
        firmOrAccount: item.firmName || item.accountName || 'Verified Record',
        amountOrMetric:
          item.amount !== null && item.amount !== undefined
            ? formatCurrencyAmount(item.amount, item.currency || 'USD')
            : '',
        achievedDate: item.achievedAt ? String(item.achievedAt).slice(0, 10) : todayStr,
        notes: item.notes || '',
        hasCertificate: Boolean(item.hasCertificate || item.certificateUrl),
        certificateUrl: item.certificateUrl || '',
        certificateMimeType: item.certificateMimeType || 'image/png',
        screenshotDataUrl: '',
        createdAt: item.achievedAt,
      };
    });

    const mappedLocal = localAchievements.map((item) => ({
      ...item,
      source: 'LOCAL',
      accountId: null,
      accountName: null,
      accountType: null,
      phaseLabel: null,
      trackGroup: 'GENERAL',
      hasCertificate: Boolean(item.screenshotDataUrl),
      certificateUrl: item.screenshotDataUrl || '',
      certificateMimeType: 'image/png',
    }));

    return [...mappedDb, ...mappedLocal].sort((a, b) =>
      String(b.achievedDate || b.createdAt || '').localeCompare(
        String(a.achievedDate || a.createdAt || '')
      )
    );
  }, [dbAchievements, localAchievements, todayStr]);

  const accountScopedRecords = useMemo(() => {
    if (!selectedAccountId) return allRecords;
    return allRecords.filter((r) => r.accountId === selectedAccountId);
  }, [allRecords, selectedAccountId]);

  const filteredRecords = useMemo(() => {
    return accountScopedRecords.filter((item) => {
      if (vaultFilter === 'PHASES') {
        return (
          item.category === 'PHASE_1_PASSED' ||
          item.category === 'PHASE_2_PASSED' ||
          item.category === 'FUNDED_EARNED'
        );
      }
      if (vaultFilter === 'PAYOUTS') return item.category === 'PAYOUT_WITHDRAWAL';
      if (vaultFilter === 'REAL') {
        return item.category === 'REAL_WITHDRAWAL' || item.trackGroup === 'REAL';
      }
      return true;
    });
  }, [accountScopedRecords, vaultFilter]);

  const summary = analytics?.summary || {};
  const byAccount = analytics?.byAccount || [];
  const earningsTimeline = analytics?.earningsTimeline || [];

  const activeAccountObj = byAccount.find((a) => a.accountId === selectedAccountId) || null;
  const isActiveProp =
    activeAccountObj &&
    (activeAccountObj.accountType === 'PROP_CHALLENGE' ||
      activeAccountObj.accountType === 'PROP_FUNDED');
  const isActiveReal =
    activeAccountObj &&
    (activeAccountObj.accountType === 'LIVE' || activeAccountObj.accountType === 'DEMO');

  const propBreakdown = useMemo(
    () =>
      buildWithdrawalBreakdown(
        earningsTimeline,
        byAccount,
        'PROP_PAYOUT',
        isActiveProp ? selectedAccountId : ''
      ),
    [earningsTimeline, byAccount, isActiveProp, selectedAccountId]
  );

  const realBreakdown = useMemo(
    () =>
      buildWithdrawalBreakdown(
        earningsTimeline,
        byAccount,
        'REAL_WITHDRAWAL',
        isActiveReal ? selectedAccountId : ''
      ),
    [earningsTimeline, byAccount, isActiveReal, selectedAccountId]
  );

  const propNetTotal = isActiveProp
    ? propBreakdown.totalAmount
    : Number(summary.propPayoutsTotal ?? propBreakdown.totalAmount ?? 0);
  const realNetTotal = isActiveReal
    ? realBreakdown.totalAmount
    : Number(summary.realWithdrawalsTotal ?? realBreakdown.totalAmount ?? 0);

  const withdrawalsWithRound = useMemo(() => {
    const chronological = [...earningsTimeline].sort(
      (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (a.idx ?? 0) - (b.idx ?? 0)
    );
    const countsByAccount = new Map();
    return chronological.map((entry) => {
      const accKey =
        entry.accountId || `name:${entry.accountName || entry.firmName || entry.type || 'account'}`;
      const nextRound = (countsByAccount.get(accKey) || 0) + 1;
      countsByAccount.set(accKey, nextRound);
      return {
        ...entry,
        accountRound: nextRound,
        roundLabel: formatRoundLabel(nextRound),
      };
    });
  }, [earningsTimeline]);

  const scopedWithdrawals = useMemo(() => {
    const list = selectedAccountId
      ? withdrawalsWithRound.filter((e) => e.accountId === selectedAccountId)
      : withdrawalsWithRound;
    return [...list].sort(
      (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.idx ?? 0) - (a.idx ?? 0)
    );
  }, [withdrawalsWithRound, selectedAccountId]);

  const filteredWithdrawals = useMemo(() => {
    if (withdrawalTypeFilter === 'ALL') return scopedWithdrawals;
    return scopedWithdrawals.filter((w) => w.type === withdrawalTypeFilter);
  }, [scopedWithdrawals, withdrawalTypeFilter]);

  const filteredWithdrawalsTotal = useMemo(
    () => filteredWithdrawals.reduce((sum, w) => sum + Number(w.amount || 0), 0),
    [filteredWithdrawals]
  );

  function findMatchingAchievementForWithdrawal(w) {
    const expectedCat = w.type === 'PROP_PAYOUT' ? 'PAYOUT_WITHDRAWAL' : 'REAL_WITHDRAWAL';
    const expectedBadge =
      w.type === 'PROP_PAYOUT' ? `PROP_PAYOUT:${w.id}` : `REAL_WDR:${w.id}`;
    return (
      allRecords.find((r) => r.id === w.id || r.badgeKey === expectedBadge) ||
      allRecords.find(
        (r) =>
          r.category === expectedCat &&
          (r.accountId || null) === (w.accountId || null) &&
          r.achievedDate === w.date
      ) ||
      null
    );
  }

  return (
    <div className="dash-cockpit">
      {/* Vault Masthead */}
      <header className="fx-module-banner is-vault fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-vault)' }}>
            Milestone &amp; Certificate Vault
          </span>
          <h1 className="fx-editorial" style={{ fontSize: '1.55rem', marginTop: 4 }}>
            Verified Passes, Payouts &amp; Withdrawals
          </h1>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Archive passed Prop phases, Funded certificates, Prop payouts, and Live broker
            withdrawals—linked directly to each trading book.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            aria-label="Filter by account"
            className="desk-select"
            value={selectedAccountId}
            onChange={(e) => handleSelectAccountFilter(e.target.value)}
          >
            <option value="">All Prop &amp; Live Accounts</option>
            {byAccount.map((acc) => (
              <option key={acc.accountId} value={acc.accountId}>
                {acc.accountName} ({formatAccountTypeLabel(acc.accountType)})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => refreshAchievements(true)}
            disabled={syncing}
          >
            {syncing ? 'Syncing…' : '↻ Sync'}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setModalOpen(true)}
          >
            + Add Certificate
          </button>
        </div>
      </header>

      {activeAccountObj && (
        <div
          className="desk-alert info"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}
        >
          <span>
            Focused on <strong>{activeAccountObj.accountName}</strong> ({activeAccountObj.firmOrBroker} · {activeAccountObj.phaseDisplay})
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleSelectAccountFilter('')}
          >
            Show All Accounts
          </button>
        </div>
      )}

      {uploadError && <div className="desk-alert error">{uploadError}</div>}

      {/* 2. 3 Clean Achievement KPI Cards */}
      <div className="bt-kpi-grid">
        <div className="card bt-kpi-card an-kpi-card accent-emerald">
          <span className="bt-kpi-label">
            {activeAccountObj ? 'ACCOUNT CASHOUTS' : 'TOTAL PAYOUTS & WITHDRAWALS'}
          </span>
          <strong className="bt-kpi-value text-profit">
            {activeAccountObj
              ? formatMoney(activeAccountObj.cashoutTotal ?? 0, activeAccountObj.currency || 'USD', { compact: true })
              : formatMoney(summary.combinedCashoutTotal ?? 0, 'USD', { compact: true })}
          </strong>
          <span className="muted bt-kpi-sub">
            {activeAccountObj
              ? `${activeAccountObj.payoutsCount} payout(s) · Largest ${formatCurrencyAmount(activeAccountObj.largestCashout ?? 0, activeAccountObj.currency || 'USD')}`
              : `Prop ${formatCurrencyAmount(summary.propPayoutsTotal ?? 0, 'USD')} · Real ${formatCurrencyAmount(summary.realWithdrawalsTotal ?? 0, 'USD')}`}
          </span>
        </div>

        <NetWithdrawalCard
          label={isActiveProp ? `${activeAccountObj.accountName} · PROP NET` : 'PROP NET WITHDRAWALS'}
          accentClass="accent-amber"
          totalAmount={propNetTotal}
          totalCount={propBreakdown.totalCount || (isActiveProp ? 0 : summary.propPayoutsCount ?? 0)}
          currency={propBreakdown.sources[0]?.currency || 'USD'}
          unitLabel="payout"
        />

        <NetWithdrawalCard
          label={isActiveReal ? `${activeAccountObj.accountName} · REAL NET` : 'REAL NET WITHDRAWALS'}
          accentClass="accent-violet"
          totalAmount={realNetTotal}
          totalCount={realBreakdown.totalCount || (isActiveReal ? 0 : summary.realWithdrawalsCount ?? 0)}
          currency={realBreakdown.sources[0]?.currency || 'USD'}
          unitLabel="withdrawal"
        />
      </div>

      {/* 3. Gallery Navigation, Filters & Content Section */}
      <section>
      <div className="ledger-filter-bar" style={{ marginBottom: 14 }}>
        <div className="seg-control" role="tablist">
          {[
            { id: 'VAULT', label: `Gallery (${accountScopedRecords.length})` },
            { id: 'WITHDRAWALS', label: `Withdrawals (${scopedWithdrawals.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={`seg-btn ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'VAULT' && (
          <div className="seg-control">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'PHASES', label: 'Passes & Funded' },
              { id: 'PAYOUTS', label: 'Prop Payouts' },
              { id: 'REAL', label: 'Live Withdrawals' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`seg-btn ${vaultFilter === f.id ? 'active' : ''}`}
                onClick={() => setVaultFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'WITHDRAWALS' && (
          <div className="seg-control">
            {[
              { id: 'ALL', label: `All (${scopedWithdrawals.length})` },
              { id: 'PROP_PAYOUT', label: 'Prop Payouts' },
              { id: 'REAL_WITHDRAWAL', label: 'Real Withdrawals' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`seg-btn ${withdrawalTypeFilter === f.id ? 'active' : ''}`}
                onClick={() => setWithdrawalTypeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && allRecords.length === 0 ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Syncing Prop &amp; Live achievements…</div>
        </div>
      ) : activeTab === 'VAULT' ? (
        filteredRecords.length === 0 ? (
          <div className="panel desk-empty">
            <div className="desk-empty-icon">
              <Trophy size={18} />
            </div>
            <div className="desk-empty-title">
              {accountScopedRecords.length === 0
                ? 'No Achievements Recorded Yet'
                : 'No achievements match this filter'}
            </div>
            <div className="desk-empty-desc">
              Pass Phase 1 or Phase 2, earn Funded status, receive a Prop Payout, or withdraw from a Live account — achievements appear automatically per account ready for your official certificate.
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setModalOpen(true)}
            >
              + Add Certificate
            </button>
          </div>
        ) : (
          <div className="ach-vault-grid">
            {filteredRecords.map((item) => {
              const isUploading = uploadingId === item.id;
              const isDragging = dragOverId === item.id;
              const isPdf = item.certificateMimeType === 'application/pdf';
              const isLocalStream = String(item.certificateUrl || '').startsWith('/api/achievements/');
              const toneClass = getCardToneClass(item);

              return (
                <article key={item.id} className={`panel ach-collector-card ${toneClass}`}>
                  <div className="ach-card-top">
                    <div className="ach-card-id">
                      <div className="ach-logo-plinth">
                        <BrandLogo name={item.firmOrAccount || 'LIVE_ACCOUNT'} size={28} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 className="ach-card-title" title={item.title}>
                          {item.title}
                        </h3>
                        <span className="muted ach-card-sub">
                          {item.firmOrAccount} · {item.achievedDate}
                        </span>
                      </div>
                    </div>
                    <span className={`tag ${CATEGORY_BADGES[item.category] || ''}`}>
                      {item.phaseLabel || CATEGORY_LABELS[item.category] || item.category}
                    </span>
                  </div>

                  {/* Account Attribution & Stage */}
                  <div className="ach-account-strip">
                    {item.accountName ? (
                      <button
                        type="button"
                        className="ach-account-pill"
                        onClick={() =>
                          handleSelectAccountFilter(
                            selectedAccountId === item.accountId ? '' : item.accountId || ''
                          )
                        }
                        title={
                          selectedAccountId === item.accountId
                            ? 'Click to clear account filter'
                            : 'Filter achievements by this account'
                        }
                      >
                        <span>{formatAccountTypeLabel(item.accountType)}</span>
                        <span>·</span>
                        <strong>{item.accountName}</strong>
                      </button>
                    ) : (
                      <span className="tag">Custom Certificate</span>
                    )}
                    {item.notes && (
                      <span className="muted" style={{ fontSize: '0.73rem' }}>
                        {item.notes}
                      </span>
                    )}
                  </div>

                  {item.amountOrMetric && (
                    <div className="ach-amount-hero">
                      <span className="muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {item.category === 'PAYOUT_WITHDRAWAL'
                          ? 'Net Payout'
                          : item.category === 'REAL_WITHDRAWAL'
                            ? 'Withdrawn'
                            : item.category === 'PHASE_1_PASSED' ||
                                item.category === 'PHASE_2_PASSED' ||
                                item.category === 'FUNDED_EARNED'
                              ? 'Profit Earned to Pass'
                              : 'Amount'}
                      </span>
                      <span className="ach-vault-amount mono-num text-profit">
                        {item.amountOrMetric}
                      </span>
                    </div>
                  )}

                  {/* Official Certificate Frame OR Drag-and-Drop Vault Slot */}
                  {item.hasCertificate ? (
                    <div
                      className="ach-cert-frame"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPreviewItem(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewItem(item);
                        }
                      }}
                    >
                      {isPdf ? (
                        <div className="ach-pdf-thumb">
                          <span aria-hidden="true">
                            <FileText size={26} />
                          </span>
                          <strong>PDF Certificate Saved</strong>
                          <span className="muted">Click to inspect &amp; download</span>
                        </div>
                      ) : isLocalStream ? (
                        <AuthenticatedImage
                          src={item.certificateUrl}
                          alt={`${item.title} certificate`}
                          className="ach-cert-img"
                        />
                      ) : (
                        <img
                          src={item.certificateUrl}
                          alt={`${item.title} certificate`}
                          className="ach-cert-img"
                        />
                      )}
                      <span className="ach-cert-overlay-pill">
                        <span className="inline-flex-icon">
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                          <span>Verified · Inspect</span>
                        </span>
                      </span>
                    </div>
                  ) : item.source === 'DB' ? (
                    <label
                      className={`ach-drop-slot${isDragging ? ' is-dragging' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverId(item.id);
                      }}
                      onDragLeave={() => setDragOverId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const file = e.dataTransfer?.files?.[0];
                        if (file) handleQuickAttachFile(item.id, file);
                        else setDragOverId(null);
                      }}
                    >
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        disabled={isUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleQuickAttachFile(item.id, file);
                          e.target.value = '';
                        }}
                        style={{ display: 'none' }}
                      />
                      <span>
                        {isUploading
                          ? 'Uploading certificate...'
                          : isDragging
                            ? 'Drop certificate file now'
                            : '+ Drop or Attach Official Certificate'}
                      </span>
                      <span className="muted" style={{ fontSize: '0.72rem' }}>
                        PNG, JPG, WebP, or PDF
                      </span>
                    </label>
                  ) : null}

                  <div className="prop-min-footer">
                    <span className="muted" style={{ fontSize: '0.76rem' }}>
                      {item.hasCertificate ? (
                        <span className="inline-flex-icon">
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                          <span>Certificate archived</span>
                        </span>
                      ) : (
                        'Awaiting certificate file'
                      )}
                    </span>
                    <div className="actions-row" style={{ gap: '0.35rem' }}>
                      {item.hasCertificate && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreviewItem(item)}
                        >
                          View
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleDeleteItem(item)}
                        title="Remove record"
                        aria-label="Remove record"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredWithdrawals.length === 0 ? (
          <div className="panel desk-empty">
            <div className="desk-empty-icon">
              <Trophy size={18} />
            </div>
            <div className="desk-empty-title">No Withdrawals Logged Yet</div>
            <div className="desk-empty-desc">
              Received Prop payouts and Live account withdrawals appear here automatically with full breakdown, split details, method, and cumulative total.
            </div>
          </div>
        ) : (
          <section className="panel panel-pad">
            <div
              className="panel-head"
              style={{
                padding: '0 0 12px',
                borderBottom: '1px solid var(--border-hairline)',
                marginBottom: 14,
              }}
            >
              <span className="panel-title">Detailed Withdrawals Log</span>
              <span className="tag tag-profit mono-num">
                Net Withdraw {formatCurrencyAmount(filteredWithdrawalsTotal, activeAccountObj?.currency || 'USD')}
              </span>
            </div>

            <div className="ledger-wrap">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Account &amp; Source</th>
                    <th>Round</th>
                    <th>Net Received</th>
                    <th>Running Total</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWithdrawals.map((w) => {
                    const isProp = w.type === 'PROP_PAYOUT';
                    const matchedCert = findMatchingAchievementForWithdrawal(w);

                    return (
                      <tr key={`${w.type}-${w.id}`}>
                        <td className="mono-num">{w.date}</td>
                        <td>
                          <span className="actions-row" style={{ gap: '0.5rem' }}>
                            <BrandLogo
                              name={w.firmName || (isProp ? 'PROP_ACCOUNT' : 'LIVE_ACCOUNT')}
                              size={24}
                            />
                            <span>
                              <strong>{w.accountName || w.firmOrAccount}</strong>
                              <span className="muted" style={{ display: 'block', fontSize: '0.73rem' }}>
                                {w.firmName}
                                {w.sourceChannel ? ` · ${w.sourceChannel}` : ''}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td>
                          <span className="tag">{w.roundLabel}</span>
                        </td>
                        <td className="mono-num tone-pos">
                          <strong>{formatCurrencyAmount(w.amount, w.currency || 'USD')}</strong>
                        </td>
                        <td className="mono-num muted">
                          {formatCurrencyAmount(w.cumulativeTotal, w.currency || 'USD')}
                        </td>
                        <td>
                          {matchedCert ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setPreviewItem(matchedCert)}
                            >
                              {matchedCert.hasCertificate ? 'View Cert' : '+ Attach'}
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
      )}
      </section>

      {/* Upload Official Certificate / Achievement Modal */}
      <AddAchievementModal
        open={modalOpen}
        accounts={contextAccounts}
        initialAccountId={selectedAccountId}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveCustomAchievement}
      />

      {/* Official Certificate Lightbox Modal */}
      {previewItem && (
        <CertificateModal
          item={previewItem}
          onClose={() => setPreviewItem(null)}
          onUpdated={() => refreshAchievements(false)}
        />
      )}
    </div>
  );
}
