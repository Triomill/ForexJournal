import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ArrowDownUp,
  BookOpen,
  Camera,
  CheckSquare,
  Download,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import SymbolIcon from '../components/SymbolIcon.jsx';
import TradeFormModal from '../components/TradeFormModal.jsx';
import TradeDetailModal from '../components/TradeDetailModal.jsx';
import { BookOpen } from 'lucide-react';
import { formatCurrencyAmount } from '../utils/formatters.js';

function getAccountBrandName(account) {
  if (!account) return 'PROP_ACCOUNT';
  return (
    account.brokerOrFirmName ||
    (account.accountType === 'LIVE' || account.accountType === 'DEMO'
      ? 'LIVE_ACCOUNT'
      : 'PROP_ACCOUNT')
  );
}

function formatTradeDateDisplay(trade) {
  const isoDate = String(trade.tradeDate || '').slice(0, 10);
  const rawTime = trade.openedAt || trade.closedAt || trade.createdAt;
  if (!rawTime) {
    return { dateStr: isoDate, timeStr: '' };
  }
  const dt = new Date(rawTime);
  if (Number.isNaN(dt.getTime())) {
    return { dateStr: isoDate, timeStr: '' };
  }
  const timeStr = dt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return { dateStr: isoDate, timeStr };
}

function formatPositionLabel(pos) {
  const upper = String(pos || '').toUpperCase();
  if (upper === 'BUY' || upper === 'LONG') return 'LONG';
  if (upper === 'SELL' || upper === 'SHORT') return 'SHORT';
  return upper || '—';
}

function formatRValue(rMultiple) {
  if (rMultiple === null || rMultiple === undefined || rMultiple === '') {
    return { text: '—', tone: 'muted' };
  }
  const num = Number(rMultiple);
  if (!Number.isFinite(num) || num === 0) {
    return { text: '0.0R', tone: 'muted' };
  }
  if (num > 0) {
    return { text: `+${num.toFixed(1)}R`, tone: 'pos' };
  }
  return { text: `-${Math.abs(num).toFixed(1)}R`, tone: 'neg' };
}

function formatSignedPnl(trade, privacyMode = false) {
  const currency = trade.currency || trade.accountCurrency || 'USD';
  if (trade.outcome === 'MISSED') {
    return { text: 'MISSED', tone: 'muted' };
  }
  if (trade.netResult === null || trade.netResult === undefined || trade.netResult === '') {
    return {
      text: trade.status === 'OPEN' ? 'OPEN' : privacyMode ? '••••' : formatCurrencyAmount(0, currency),
      tone: 'muted',
    };
  }
  const num = Number(trade.netResult);
  if (privacyMode) {
    return {
      text: '••••••',
      tone: num > 0 ? 'pos' : num < 0 ? 'neg' : 'muted',
    };
  }
  if (!Number.isFinite(num) || num === 0) {
    return { text: formatCurrencyAmount(0, currency), tone: 'muted' };
  }
  const absFormatted = formatCurrencyAmount(Math.abs(num), currency);
  if (num > 0) {
    return { text: `+${absFormatted}`, tone: 'pos' };
  }
  return { text: `-${absFormatted}`, tone: 'neg' };
}

function getGradeTagClass(grade) {
  const g = String(grade || '').toUpperCase();
  if (g === 'S') return 'tag-violet';
  if (g === 'A') return 'tag-profit';
  if (g === 'B') return 'tag-info';
  if (g === 'C') return 'tag-caution';
  if (g === 'D' || g === 'F') return 'tag-loss';
  return '';
}

const OUTCOME_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'WIN', label: 'Wins' },
  { id: 'LOSS', label: 'Losses' },
  { id: 'BREAK_EVEN', label: 'BE' },
  { id: 'OPEN', label: 'Open' },
  { id: 'MISSED', label: 'Missed' },
];

export default function TradesPage() {
  const outletCtx = useOutletContext() || {};
  const privacyMode = Boolean(outletCtx.privacyMode);
  const { user } = useAuth();
  const { accounts, selectedAccountId, refreshAccounts } = useAccounts();

  const [trades, setTrades] = useState([]);
  const [strategies, setStrategies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [sideFilter, setSideFilter] = useState('ALL'); // ALL | LONG | SHORT
  const [strategyFilter, setStrategyFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState({ key: 'date', dir: 'desc' });

  const [selectMode, setSelectMode] = useState(false);
  const [selectedTradeIds, setSelectedTradeIds] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const [formState, setFormState] = useState({ open: false, trade: null });
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [confirmDeleteTrade, setConfirmDeleteTrade] = useState(null);

  const accountsMap = useMemo(() => {
    const map = new Map();
    for (const acc of accounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [accounts]);

  const loadTrades = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const baseParams = {
        ...(selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {}),
        sortBy: 'tradeDate',
        sortOrder: 'desc',
        limit: 100,
      };
      const firstRes = await api.trades.list({ ...baseParams, page: 1 });
      const collected = [...(firstRes.data?.trades || [])];
      const totalPages = Math.min(firstRes.meta?.pagination?.totalPages || 1, 5);
      if (totalPages > 1) {
        const restResponses = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, idx) =>
            api.trades.list({ ...baseParams, page: idx + 2 })
          )
        );
        for (const r of restResponses) {
          collected.push(...(r.data?.trades || []));
        }
      }
      setTrades(collected);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    loadTrades();
  }, [loadTrades]);

  useEffect(() => {
    function handleExternalTradeSaved() {
      loadTrades();
    }
    window.addEventListener('forex-journal:trade-saved', handleExternalTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleExternalTradeSaved);
  }, [loadTrades]);

  useEffect(() => {
    api.strategies
      .list()
      .then((res) => setStrategies(res.data?.strategies || []))
      .catch(() => setStrategies([]));
  }, []);

  const filteredTrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normalizedQ = q.replace(/\//g, '');

    const matching = trades.filter((t) => {
      if (outcomeFilter === 'OPEN') {
        if (t.status !== 'OPEN') return false;
      } else if (outcomeFilter !== 'ALL') {
        if (t.outcome !== outcomeFilter) return false;
      }

      const posLabel = formatPositionLabel(t.position);
      if (sideFilter !== 'ALL' && posLabel !== sideFilter) {
        return false;
      }

      if (strategyFilter === 'NONE' && t.strategyId) return false;
      if (strategyFilter !== 'ALL' && strategyFilter !== 'NONE' && t.strategyId !== strategyFilter) {
        return false;
      }

      if (!q) return true;

      const symbolRaw = String(t.pair || '').toLowerCase();
      const symbolNoSlash = symbolRaw.replace(/\//g, '');
      const rawPos = String(t.position || '').toLowerCase();
      const model = String(t.strategyName || 'No model').toLowerCase();
      const accName = String(t.accountName || '').toLowerCase();
      const notes = [t.notes, t.psychology?.notes, t.psychology?.lessonsLearned]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return (
        symbolRaw.includes(q) ||
        symbolNoSlash.includes(normalizedQ) ||
        posLabel.toLowerCase().includes(q) ||
        rawPos.includes(q) ||
        model.includes(q) ||
        accName.includes(q) ||
        notes.includes(q)
      );
    });

    const mult = sortConfig.dir === 'asc' ? 1 : -1;
    return [...matching].sort((a, b) => {
      if (sortConfig.key === 'pair') {
        return String(a.pair || '').localeCompare(String(b.pair || '')) * mult;
      }
      if (sortConfig.key === 'r') {
        return (Number(a.rMultiple || 0) - Number(b.rMultiple || 0)) * mult;
      }
      if (sortConfig.key === 'pnl') {
        return (Number(a.netResult || 0) - Number(b.netResult || 0)) * mult;
      }
      const dCmp = String(a.tradeDate || '').localeCompare(String(b.tradeDate || ''));
      if (dCmp !== 0) return dCmp * mult;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || '')) * mult;
    });
  }, [trades, searchQuery, outcomeFilter, sideFilter, strategyFilter, sortConfig]);

  const filteredStats = useMemo(() => {
    const closed = filteredTrades.filter(
      (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED'
    );
    const wins = closed.filter((t) => t.outcome === 'WIN').length;
    const losses = closed.filter((t) => t.outcome === 'LOSS').length;
    const breakevens = closed.filter((t) => t.outcome === 'BREAK_EVEN').length;
    const missed = filteredTrades.filter((t) => t.outcome === 'MISSED').length;
    const openCount = filteredTrades.filter((t) => t.status === 'OPEN').length;
    const winRate = closed.length > 0 ? ((wins / closed.length) * 100).toFixed(1) : null;
    const currencies = [
      ...new Set(closed.map((t) => t.currency || t.accountCurrency || user?.reportingCurrency || 'USD')),
    ];
    const currencyConflict = currencies.length > 1;
    const netPnl = closed.reduce((sum, t) => sum + Number(t.netResult || 0), 0);
    const withR = closed.filter((t) => t.rMultiple !== null && t.rMultiple !== undefined && t.rMultiple !== '');
    const avgR =
      withR.length > 0
        ? withR.reduce((sum, t) => sum + Number(t.rMultiple || 0), 0) / withR.length
        : null;

    return {
      totalVisible: filteredTrades.length,
      closedCount: closed.length,
      wins,
      losses,
      breakevens,
      missed,
      openCount,
      winRate,
      currencyConflict,
      currency: currencies[0] || user?.reportingCurrency || 'USD',
      netPnl,
      avgR,
    };
  }, [filteredTrades, user?.reportingCurrency]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    outcomeFilter !== 'ALL' ||
    sideFilter !== 'ALL' ||
    strategyFilter !== 'ALL';

  function resetFilters() {
    setSearchQuery('');
    setOutcomeFilter('ALL');
    setSideFilter('ALL');
    setStrategyFilter('ALL');
  }

  function toggleSort(key) {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' }
    );
  }

  function toggleSelectMode() {
    setSelectMode((prev) => {
      const next = !prev;
      if (!next) setSelectedTradeIds(new Set());
      return next;
    });
  }

  function toggleTradeSelection(tradeId) {
    setSelectedTradeIds((prev) => {
      const next = new Set(prev);
      if (next.has(tradeId)) next.delete(tradeId);
      else next.add(tradeId);
      return next;
    });
  }

  function handleToggleSelectAllVisible() {
    if (filteredTrades.length === 0) return;
    const allVisibleSelected = filteredTrades.every((t) => selectedTradeIds.has(t.id));
    if (allVisibleSelected) {
      setSelectedTradeIds(new Set());
    } else {
      setSelectedTradeIds(new Set(filteredTrades.map((t) => t.id)));
    }
  }

  async function handleSaveTrade(payload) {
    let res;
    if (formState.trade) {
      res = await api.trades.update(formState.trade.id, payload);
    } else {
      res = await api.trades.create(payload);
    }
    await Promise.all([loadTrades(), refreshAccounts()]);
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    return res.data?.trades || (res.data?.trade ? [res.data.trade] : []);
  }

  async function handleConfirmedDelete() {
    if (!confirmDeleteTrade) return;
    await api.trades.remove(confirmDeleteTrade.id);
    setConfirmDeleteTrade(null);
    setSelectedTrade(null);
    await Promise.all([loadTrades(), refreshAccounts()]);
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
  }

  async function handleConfirmedBulkDelete() {
    if (selectedTradeIds.size === 0) return;
    setBulkDeleting(true);
    setError(null);
    try {
      for (const id of selectedTradeIds) {
        await api.trades.remove(id);
      }
      setSelectedTradeIds(new Set());
      setConfirmBulkDelete(false);
      setSelectMode(false);
      await Promise.all([loadTrades(), refreshAccounts()]);
      window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const { blob, filename } = await api.trades.exportCsv({
        ...(selectedAccountId !== AGGREGATED_ACCOUNT_MODE ? { accountId: selectedAccountId } : {}),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'trades.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  const allVisibleSelected =
    filteredTrades.length > 0 && filteredTrades.every((t) => selectedTradeIds.has(t.id));

  const inspectedIdx = selectedTrade
    ? filteredTrades.findIndex((t) => t.id === selectedTrade.id)
    : -1;

  return (
    <div className="ledger-workbench">
      {/* Compact Inline Ledger Header Bar with Proportional Outcome Strip */}
      <section className="ledger-ribbon fx-zone-slate" aria-label="Filtered ledger metrics">
        <div className="ledger-ribbon-title">
          <BookOpen size={17} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <strong>Execution Ledger</strong>
            <span className="muted" style={{ fontSize: '0.74rem', marginLeft: 8 }}>
              {filteredStats.totalVisible} shown · {filteredStats.closedCount} closed
            </span>
          </div>
          {filteredStats.totalVisible > 0 && (
            <div
              className="ledger-outcome-bar"
              title={`${filteredStats.wins}W · ${filteredStats.losses}L · ${filteredStats.breakevens}BE · ${filteredStats.missed} Missed`}
              aria-hidden="true"
            >
              {filteredStats.wins > 0 && (
                <span style={{ flex: filteredStats.wins, background: 'var(--signal-profit)' }} />
              )}
              {filteredStats.losses > 0 && (
                <span style={{ flex: filteredStats.losses, background: 'var(--signal-loss)' }} />
              )}
              {filteredStats.breakevens > 0 && (
                <span style={{ flex: filteredStats.breakevens, background: 'var(--text-muted)' }} />
              )}
              {filteredStats.missed > 0 && (
                <span style={{ flex: filteredStats.missed, background: 'var(--mod-strategy)' }} />
              )}
              {filteredStats.openCount > 0 && (
                <span style={{ flex: filteredStats.openCount, background: 'var(--accent-primary)' }} />
              )}
            </div>
          )}
        </div>

        <div className="ledger-ribbon-stats">
          <div className="ledger-ribbon-stat">
            <span className="label-kicker">Win Rate</span>
            <strong className="mono-num">
              {filteredStats.winRate !== null ? `${filteredStats.winRate}%` : '—'}{' '}
              <small className="muted">({filteredStats.wins}W/{filteredStats.losses}L)</small>
            </strong>
          </div>

          <div className="ledger-ribbon-stat">
            <span className="label-kicker">Avg R</span>
            <strong
              className={`mono-num ${
                filteredStats.avgR > 0
                  ? 'tone-pos'
                  : filteredStats.avgR < 0
                    ? 'tone-neg'
                    : ''
              }`}
            >
              {filteredStats.avgR !== null
                ? `${filteredStats.avgR > 0 ? '+' : ''}${filteredStats.avgR.toFixed(2)}R`
                : '—'}
            </strong>
          </div>

          <div className="ledger-ribbon-stat">
            <span className="label-kicker">Filtered P/L</span>
            <strong
              className={`mono-num ${
                !filteredStats.currencyConflict && filteredStats.netPnl > 0
                  ? 'tone-pos'
                  : !filteredStats.currencyConflict && filteredStats.netPnl < 0
                    ? 'tone-neg'
                    : ''
              }`}
            >
              {filteredStats.currencyConflict
                ? 'Multi-CCY'
                : privacyMode
                  ? '••••••'
                  : `${filteredStats.netPnl > 0 ? '+' : ''}${formatCurrencyAmount(
                      filteredStats.netPnl,
                      filteredStats.currency
                    )}`}
            </strong>
          </div>
        </div>
      </section>

      {/* Filter & Action Toolbar */}
      <section className="ledger-filter-bar" aria-label="Trade filters and actions">
        <div className="ledger-filter-group">
          <div className="ledger-search-wrap">
            <Search size={14} className="ledger-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="ledger-search-input"
              placeholder="Search pair, model, account, notes…"
              aria-label="Search trades"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="seg-control" role="group" aria-label="Filter by outcome">
            {OUTCOME_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`seg-btn ${outcomeFilter === f.id ? 'active' : ''}`}
                onClick={() => setOutcomeFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            className="desk-select"
            aria-label="Filter by direction"
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
          >
            <option value="ALL">All Sides</option>
            <option value="LONG">Long</option>
            <option value="SHORT">Short</option>
          </select>

          <select
            className="desk-select"
            aria-label="Filter by strategy"
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value)}
          >
            <option value="ALL">All Models</option>
            <option value="NONE">No Model</option>
            {strategies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
              <X size={13} />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="ledger-filter-group">
          <button
            type="button"
            className={`btn btn-sm ${selectMode ? 'btn-primary' : 'btn-secondary'}`}
            onClick={toggleSelectMode}
            aria-pressed={selectMode}
          >
            <CheckSquare size={14} />
            <span>Select</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            <Download size={14} />
            <span>{exporting ? 'Exporting…' : 'CSV'}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setFormState({ open: true, trade: null })}
          >
            <Plus size={14} />
            <span>Log Trade</span>
          </button>
        </div>
      </section>

      {error && <div className="desk-alert error">{error}</div>}

      {/* Ledger Table Panel */}
      <section className="panel" aria-label="Trade ledger">
        {selectMode && (
          <div className="panel-head" style={{ background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleToggleSelectAllVisible}
              >
                {allVisibleSelected ? 'Clear All' : 'Select All Visible'}
              </button>
              <span className="muted" style={{ fontSize: '0.78rem' }}>
                {selectedTradeIds.size} selected
              </span>
            </div>

            {selectedTradeIds.size > 0 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmBulkDelete(true)}
              >
                <Trash2 size={13} />
                <span>Delete ({selectedTradeIds.size})</span>
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="desk-empty">
            <div className="desk-empty-desc">Loading trade ledger…</div>
          </div>
        ) : filteredTrades.length === 0 ? (
          <div className="desk-empty">
            <div className="desk-empty-icon">
              <BookOpen size={18} />
            </div>
            <div className="desk-empty-title">
              {hasActiveFilters ? 'No trades match active filters' : 'No trades logged yet'}
            </div>
            <div className="desk-empty-desc">
              {hasActiveFilters
                ? 'Adjust your search query or clear filters to restore the full execution ledger.'
                : 'Log your first execution to populate equity analytics, strategy edge, and calendar attribution.'}
            </div>
            {hasActiveFilters ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setFormState({ open: true, trade: null })}
              >
                + Log First Trade
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="ledger-wrap ledger-desktop-table">
              <table className="ledger-table">
                <thead>
                  <tr>
                    {selectMode && (
                      <th style={{ width: 38 }}>
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={handleToggleSelectAllVisible}
                          aria-label="Select all visible trades"
                        />
                      </th>
                    )}
                    <th>
                      <button type="button" className="ledger-sort-btn" onClick={() => toggleSort('date')}>
                        <span>Date / Time</span>
                        <ArrowDownUp size={11} />
                      </button>
                    </th>
                    <th>Account</th>
                    <th>
                      <button type="button" className="ledger-sort-btn" onClick={() => toggleSort('pair')}>
                        <span>Symbol</span>
                        <ArrowDownUp size={11} />
                      </button>
                    </th>
                    <th>Side</th>
                    <th>Model</th>
                    <th>Grade</th>
                    <th className="num">
                      <button type="button" className="ledger-sort-btn" onClick={() => toggleSort('r')}>
                        <span>RR</span>
                        <ArrowDownUp size={11} />
                      </button>
                    </th>
                    <th className="num">
                      <button type="button" className="ledger-sort-btn" onClick={() => toggleSort('pnl')}>
                        <span>Net P/L</span>
                        <ArrowDownUp size={11} />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTrades.map((t) => {
                    const accountObj = accountsMap.get(t.accountId);
                    const { dateStr, timeStr } = formatTradeDateDisplay(t);
                    const posLabel = formatPositionLabel(t.position);
                    const rInfo = formatRValue(t.rMultiple);
                    const pnlInfo = formatSignedPnl(t, privacyMode);
                    const isChecked = selectedTradeIds.has(t.id);
                    const isInspected = selectedTrade?.id === t.id;

                    return (
                      <tr
                        key={t.id}
                        className={`ledger-row ${isChecked || isInspected ? 'active' : ''}`}
                        onClick={() => {
                          if (selectMode) toggleTradeSelection(t.id);
                          else setSelectedTrade(t);
                        }}
                      >
                        {selectMode && (
                          <td
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleTradeSelection(t.id);
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              aria-label={`Select trade ${t.pair} on ${dateStr}`}
                            />
                          </td>
                        )}

                        <td>
                          <div className="mono-num" style={{ fontSize: '0.8rem' }}>
                            {dateStr}
                          </div>
                          {timeStr && (
                            <div className="mono-num muted" style={{ fontSize: '0.7rem' }}>
                              {timeStr}
                            </div>
                          )}
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <BrandLogo
                              name={getAccountBrandName(
                                accountObj || { brokerOrFirmName: t.accountName }
                              )}
                              size={18}
                            />
                            <span>
                              {t.accountName || accountObj?.accountName || 'Account'}
                              {(accountObj?.accountType === 'PROP_CHALLENGE' ||
                                accountObj?.accountType === 'PROP_FUNDED') &&
                                t.accountPhase &&
                                t.accountPhase !== 'LIVE' && (
                                  <small className="muted" style={{ marginLeft: 5, fontSize: '0.7rem' }}>
                                    ·{' '}
                                    {t.accountPhase === 'FUNDED'
                                      ? 'Funded'
                                      : t.accountPhase === 'PHASE_2'
                                        ? 'P2'
                                        : 'P1'}
                                    {t.resetCycle > 1 ? ` #${t.resetCycle}` : ''}
                                  </small>
                                )}
                            </span>
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <SymbolIcon symbol={t.pair} size={20} />
                            <strong className="mono-num">{String(t.pair || '').toUpperCase()}</strong>
                          </div>
                        </td>

                        <td>
                          <span
                            className={`tag ${
                              posLabel === 'LONG'
                                ? 'tag-info'
                                : posLabel === 'SHORT'
                                  ? 'tag-terracotta'
                                  : ''
                            }`}
                          >
                            {posLabel}
                          </span>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {t.strategyName ? (
                              <span>{t.strategyName}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                            {Number(t.screenshotCount || t.screenshots?.length || 0) > 0 && (
                              <span
                                className="tag"
                                title={`${t.screenshotCount || t.screenshots?.length} chart attachment(s)`}
                                style={{ height: 18, padding: '0 5px', fontSize: '0.65rem' }}
                              >
                                <Camera size={10} />
                                <span>{t.screenshotCount || t.screenshots?.length}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td>
                          {t.tradeGrade ? (
                            <span className={`tag mono-num ${getGradeTagClass(t.tradeGrade)}`}>
                              {t.tradeGrade}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>

                        <td
                          className={`num mono-num ${
                            rInfo.tone === 'pos'
                              ? 'tone-pos'
                              : rInfo.tone === 'neg'
                                ? 'tone-neg'
                                : 'muted'
                          }`}
                        >
                          {rInfo.text}
                        </td>

                        <td
                          className={`num mono-num ${
                            pnlInfo.tone === 'pos'
                              ? 'tone-pos'
                              : pnlInfo.tone === 'neg'
                                ? 'tone-neg'
                                : 'muted'
                          }`}
                          style={{ fontWeight: 600 }}
                        >
                          {pnlInfo.text}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Rows */}
            <div className="ledger-mobile-list">
              {filteredTrades.map((t) => {
                const { dateStr } = formatTradeDateDisplay(t);
                const posLabel = formatPositionLabel(t.position);
                const rInfo = formatRValue(t.rMultiple);
                const pnlInfo = formatSignedPnl(t, privacyMode);
                return (
                  <div
                    key={t.id}
                    className="ledger-mobile-item"
                    onClick={() => setSelectedTrade(t)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <SymbolIcon symbol={t.pair} size={22} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong className="mono-num">{String(t.pair || '').toUpperCase()}</strong>
                          <span
                            className={`tag ${
                              posLabel === 'LONG' ? 'tag-profit' : 'tag-loss'
                            }`}
                          >
                            {posLabel}
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: '0.73rem', marginTop: 2 }}>
                          {dateStr} · {t.strategyName || 'No model'}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div
                        className={`mono-num ${
                          pnlInfo.tone === 'pos'
                            ? 'tone-pos'
                            : pnlInfo.tone === 'neg'
                              ? 'tone-neg'
                              : 'muted'
                        }`}
                        style={{ fontWeight: 600, fontSize: '0.88rem' }}
                      >
                        {pnlInfo.text}
                      </div>
                      <div className="mono-num muted" style={{ fontSize: '0.72rem' }}>
                        {rInfo.text}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {formState.open && (
        <TradeFormModal
          trade={formState.trade}
          accounts={accounts}
          strategies={strategies}
          defaultAccountId={selectedAccountId}
          onClose={() => setFormState({ open: false, trade: null })}
          onSave={handleSaveTrade}
        />
      )}

      {selectedTrade && (
        <TradeDetailModal
          trade={selectedTrade}
          account={accountsMap.get(selectedTrade.accountId) || null}
          onClose={() => setSelectedTrade(null)}
          onEdit={(t) => {
            setSelectedTrade(null);
            setFormState({ open: true, trade: t });
          }}
          onDelete={(t) => setConfirmDeleteTrade(t)}
          hasPrev={inspectedIdx > 0}
          hasNext={inspectedIdx >= 0 && inspectedIdx < filteredTrades.length - 1}
          onPrev={() =>
            inspectedIdx > 0 && setSelectedTrade(filteredTrades[inspectedIdx - 1])
          }
          onNext={() =>
            inspectedIdx >= 0 &&
            inspectedIdx < filteredTrades.length - 1 &&
            setSelectedTrade(filteredTrades[inspectedIdx + 1])
          }
        />
      )}

      {confirmDeleteTrade && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Trade Deletion"
        >
          <div className="panel panel-pad" style={{ maxWidth: 420, width: '100%' }}>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Delete Trade?</h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 16 }}>
              Permanently delete{' '}
              <strong>
                {confirmDeleteTrade.pair} ({formatPositionLabel(confirmDeleteTrade.position)})
              </strong>{' '}
              from {String(confirmDeleteTrade.tradeDate).slice(0, 10)}? Account balances and
              analytics will recalculate automatically.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmDeleteTrade(null)}
              >
                Cancel
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleConfirmedDelete}>
                Delete Trade
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmBulkDelete && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Bulk Trade Deletion"
        >
          <div className="panel panel-pad" style={{ maxWidth: 420, width: '100%' }}>
            <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>
              Delete {selectedTradeIds.size} Trade(s)?
            </h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 16 }}>
              Permanently delete the {selectedTradeIds.size} selected trade
              {selectedTradeIds.size === 1 ? '' : 's'}? Account balances and analytics will
              recalculate automatically.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={bulkDeleting}
                onClick={() => setConfirmBulkDelete(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={bulkDeleting}
                onClick={handleConfirmedBulkDelete}
              >
                {bulkDeleting ? 'Deleting…' : `Delete (${selectedTradeIds.size})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
