import { useState, useEffect, useCallback, useMemo } from 'react';
import { BarChart3, BookOpen, Search, Target, Trophy } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';
import SymbolIcon from '../components/SymbolIcon.jsx';
import StrategyFormModal, {
  SESSION_DISPLAY_MAP,
  parseRuleLines,
} from '../components/StrategyFormModal.jsx';
import StrategyDetailModal from '../components/StrategyDetailModal.jsx';

const BADGE_TONES = [
  { bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.34)', color: '#34d399' },
  { bg: 'rgba(59, 130, 246, 0.14)', border: 'rgba(59, 130, 246, 0.34)', color: '#60a5fa' },
  { bg: 'rgba(168, 85, 247, 0.14)', border: 'rgba(168, 85, 247, 0.34)', color: '#c084fc' },
  { bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.34)', color: '#fbbf24' },
  { bg: 'rgba(236, 72, 153, 0.14)', border: 'rgba(236, 72, 153, 0.34)', color: '#f472b6' },
  { bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.34)', color: '#22d3ee' },
];

function getToneForName(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 997;
  }
  return BADGE_TONES[Math.abs(hash) % BADGE_TONES.length];
}

function getInitials(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'PB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function formatProfitFactor(analytics) {
  const wins = analytics?.winningTrades ?? 0;
  const losses = analytics?.losingTrades ?? 0;
  if (wins > 0 && losses === 0) return '∞';
  if (analytics?.profitFactor == null) return '—';
  return Number(analytics.profitFactor).toFixed(2);
}

function getRuleCount(strategy) {
  const combinedRiskRules = new Set([
    ...parseRuleLines(strategy.tradingRules),
    ...parseRuleLines(strategy.riskManagementRules),
  ]);
  return (
    parseRuleLines(strategy.entryConditions).length +
    parseRuleLines(strategy.exitConditions).length +
    combinedRiskRules.size
  );
}

function StrategiesPage() {
  const { user } = useAuth();
  const currency = user?.reportingCurrency || 'USD';

  const [strategies, setStrategies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ACTIVE | ARCHIVED

  const [detailStrategyId, setDetailStrategyId] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingStrategy, setEditingStrategy] = useState(null);

  const loadStrategies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.strategies.list();
      setStrategies(res.data?.strategies || []);
    } catch (err) {
      setError(err.message || 'Failed to load strategies.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStrategies();
  }, [loadStrategies]);

  useEffect(() => {
    const handleTradeSaved = () => loadStrategies();
    window.addEventListener('forex-journal:trade-saved', handleTradeSaved);
    return () => window.removeEventListener('forex-journal:trade-saved', handleTradeSaved);
  }, [loadStrategies]);

  const counts = useMemo(() => {
    let active = 0;
    let archived = 0;
    for (const s of strategies) {
      if (s.status === 'ARCHIVED') archived += 1;
      else active += 1;
    }
    return { all: strategies.length, active, archived };
  }, [strategies]);

  const spotlight = useMemo(() => {
    if (strategies.length === 0) {
      return { topPnl: null, bestWinRate: null, mostExecuted: null };
    }
    const sortedByPnl = [...strategies].sort(
      (a, b) => (b.analytics?.netProfitLoss ?? 0) - (a.analytics?.netProfitLoss ?? 0)
    );
    const traded = strategies.filter((s) => (s.analytics?.totalClosedTrades ?? 0) > 0);
    const bestWinRate =
      traded.length > 0
        ? [...traded].sort((a, b) => (b.analytics?.winRate ?? 0) - (a.analytics?.winRate ?? 0))[0]
        : null;
    const mostExecuted =
      traded.length > 0
        ? [...traded].sort(
            (a, b) => (b.analytics?.totalClosedTrades ?? 0) - (a.analytics?.totalClosedTrades ?? 0)
          )[0]
        : null;
    return {
      topPnl: sortedByPnl[0] || null,
      bestWinRate,
      mostExecuted,
    };
  }, [strategies]);

  const filteredStrategies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return strategies.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      const inName = s.name?.toLowerCase().includes(q);
      const inDesc = s.description?.toLowerCase().includes(q);
      const inPairs = (s.applicablePairs || []).some((p) => p.toLowerCase().includes(q));
      return inName || inDesc || inPairs;
    });
  }, [strategies, statusFilter, searchQuery]);

  const detailStrategy = useMemo(
    () => strategies.find((s) => s.id === detailStrategyId) || null,
    [strategies, detailStrategyId]
  );

  const openCreateModal = () => {
    setEditingStrategy(null);
    setShowFormModal(true);
  };

  const openEditStrategy = (strategy) => {
    setDetailStrategyId(null);
    setEditingStrategy(strategy);
    setShowFormModal(true);
  };

  const handleSaveForm = async (payload) => {
    if (editingStrategy) {
      await api.strategies.update(editingStrategy.id, payload);
    } else {
      await api.strategies.create(payload);
    }
    await loadStrategies();
    setShowFormModal(false);
    setEditingStrategy(null);
  };

  const handleToggleArchive = async (strategy) => {
    setError('');
    try {
      if (strategy.status === 'ACTIVE') {
        await api.strategies.archive(strategy.id);
      } else {
        await api.strategies.update(strategy.id, { status: 'ACTIVE' });
      }
      await loadStrategies();
    } catch (err) {
      setError(err.message || 'Failed to update strategy status.');
    }
  };

  const handleDelete = async (strategy) => {
    setError('');
    try {
      await api.strategies.remove(strategy.id);
      if (detailStrategyId === strategy.id) {
        setDetailStrategyId(null);
      }
      await loadStrategies();
    } catch (err) {
      setError(err.message || 'Failed to delete strategy.');
    }
  };

  return (
    <div className="dash-cockpit">
      <header className="fx-module-banner is-strategy fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-strategy)' }}>
            Trading Strategies
          </span>
          <h1 className="fx-editorial" style={{ fontSize: '1.55rem', marginTop: 4 }}>
            Setup Playbooks &amp; Expectancy
          </h1>
          <p className="muted" style={{ fontSize: '0.82rem', marginTop: 4, maxWidth: 560 }}>
            Document your entry and exit rules and track how each setup performs over time.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag tag-violet mono-num">{counts.active} Active Playbooks</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
            + New Strategy
          </button>
        </div>
      </header>

      {/* Top Controls */}
      <section className="ledger-filter-bar" aria-label="Strategy filters">
        <div className="ledger-filter-group">
          <div className="ledger-search-wrap">
            <Search size={14} className="ledger-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="ledger-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search strategies..."
              aria-label="Search strategies"
            />
          </div>
        </div>

        <div className="seg-control" role="tablist" aria-label="Filter by status">
          {[
            { id: 'ALL', label: `All (${counts.all})` },
            { id: 'ACTIVE', label: `Active (${counts.active})` },
            { id: 'ARCHIVED', label: `Archived (${counts.archived})` },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === pill.id}
              className={`seg-btn ${statusFilter === pill.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </section>

      {error && <div className="desk-alert error">{error}</div>}

      {loading ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Loading strategies…</div>
        </div>
      ) : strategies.length === 0 ? (
        <div className="panel desk-empty">
          <div className="desk-empty-icon">
            <Target size={18} />
          </div>
          <div className="desk-empty-title">No strategies documented yet</div>
          <div className="desk-empty-desc">
            Document your custom setups, entry/exit checklists, and risk rules to measure what truly
            generates edge.
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateModal}>
            + Create Strategy
          </button>
        </div>
      ) : (
        <>
          {/* Edge Spotlight Strip (Unified Hairline 3-Column Strip) */}
          <div className="metric-strip cols-3" style={{ marginBottom: 16 }}>
            <div
              className="metric-cell"
              style={{ cursor: spotlight.topPnl ? 'pointer' : 'default' }}
              onClick={() => spotlight.topPnl && setDetailStrategyId(spotlight.topPnl.id)}
              role={spotlight.topPnl ? 'button' : undefined}
              tabIndex={spotlight.topPnl ? 0 : undefined}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && spotlight.topPnl) {
                  e.preventDefault();
                  setDetailStrategyId(spotlight.topPnl.id);
                }
              }}
            >
              <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Trophy size={12} aria-hidden="true" />
                <span>Top P&amp;L Playbook</span>
              </span>
              {spotlight.topPnl ? (
                <>
                  <strong style={{ fontSize: '0.96rem' }}>{spotlight.topPnl.name}</strong>
                  <span
                    className={`metric-value ${
                      (spotlight.topPnl.analytics?.netProfitLoss ?? 0) >= 0
                        ? 'tone-pos'
                        : 'tone-neg'
                    }`}
                    style={{ fontSize: '1.05rem' }}
                  >
                    {formatCurrencyAmount(spotlight.topPnl.analytics?.netProfitLoss ?? 0, currency, {
                      signed: true,
                    })}
                  </span>
                </>
              ) : (
                <span className="muted" style={{ fontSize: '0.8rem' }}>Ready for trades</span>
              )}
            </div>

            <div
              className="metric-cell"
              style={{ cursor: spotlight.bestWinRate ? 'pointer' : 'default' }}
              onClick={() =>
                spotlight.bestWinRate && setDetailStrategyId(spotlight.bestWinRate.id)
              }
              role={spotlight.bestWinRate ? 'button' : undefined}
              tabIndex={spotlight.bestWinRate ? 0 : undefined}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && spotlight.bestWinRate) {
                  e.preventDefault();
                  setDetailStrategyId(spotlight.bestWinRate.id);
                }
              }}
            >
              <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Target size={12} aria-hidden="true" />
                <span>Best Win Rate</span>
              </span>
              {spotlight.bestWinRate ? (
                <>
                  <strong style={{ fontSize: '0.96rem' }}>{spotlight.bestWinRate.name}</strong>
                  <span className="metric-value tone-pos" style={{ fontSize: '1.05rem' }}>
                    {spotlight.bestWinRate.analytics?.winRate ?? 0}% ({spotlight.bestWinRate.analytics?.winningTrades ?? 0}W/
                    {spotlight.bestWinRate.analytics?.losingTrades ?? 0}L)
                  </span>
                </>
              ) : (
                <span className="muted" style={{ fontSize: '0.8rem' }}>Close a trade to track</span>
              )}
            </div>

            <div
              className="metric-cell"
              style={{ cursor: spotlight.mostExecuted ? 'pointer' : 'default' }}
              onClick={() =>
                spotlight.mostExecuted && setDetailStrategyId(spotlight.mostExecuted.id)
              }
              role={spotlight.mostExecuted ? 'button' : undefined}
              tabIndex={spotlight.mostExecuted ? 0 : undefined}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && spotlight.mostExecuted) {
                  e.preventDefault();
                  setDetailStrategyId(spotlight.mostExecuted.id);
                }
              }}
            >
              <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <BarChart3 size={12} aria-hidden="true" />
                <span>Most Executed</span>
              </span>
              {spotlight.mostExecuted ? (
                <>
                  <strong style={{ fontSize: '0.96rem' }}>{spotlight.mostExecuted.name}</strong>
                  <span className="metric-value" style={{ fontSize: '1.05rem' }}>
                    {spotlight.mostExecuted.analytics?.totalClosedTrades ?? 0} closed trades
                  </span>
                </>
              ) : (
                <span className="muted" style={{ fontSize: '0.8rem' }}>No closed trades yet</span>
              )}
            </div>
          </div>

          {filteredStrategies.length === 0 ? (
            <div className="playbook-empty">
              <div className="playbook-empty-icon" aria-hidden="true">
                <Search size={26} />
              </div>
              <h3>No matching playbooks</h3>
              <p>Try clearing your search or switching the status filter.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="playbooks-grid">
              {filteredStrategies.map((strategy) => {
                const a = strategy.analytics || {};
                const tone = getToneForName(strategy.name);
                const net = a.netProfitLoss ?? 0;
                const closedCount = a.totalClosedTrades ?? 0;
                const winRate = a.winRate ?? 0;
                const pfDisplay = formatProfitFactor(a);
                const ruleCount = getRuleCount(strategy);
                const pairs = strategy.applicablePairs || [];
                const sessions = strategy.applicableSessions || [];
                const isActive = strategy.status !== 'ARCHIVED';

                return (
                  <article
                    key={strategy.id}
                    className={`playbook-card${!isActive ? ' archived' : ''}`}
                    style={{ borderLeft: `3px solid ${tone.color}` }}
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailStrategyId(strategy.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setDetailStrategyId(strategy.id);
                      }
                    }}
                  >
                    {/* Top Row */}
                    <div className="playbook-card-header">
                      <div className="playbook-card-identity">
                        <span
                          className="playbook-monogram"
                          style={{
                            backgroundColor: tone.bg,
                            borderColor: tone.border,
                            color: tone.color,
                          }}
                        >
                          {getInitials(strategy.name)}
                        </span>
                        <h3 className="playbook-card-title">{strategy.name}</h3>
                      </div>

                      <span
                        className={`tag ${isActive ? 'tag-profit' : ''}`}
                      >
                        {strategy.status}
                      </span>
                    </div>

                    {/* Description (1-2 line preview) */}
                    <p className="playbook-card-desc">
                      {strategy.description || 'No thesis documented yet — click to open playbook.'}
                    </p>

                    {/* Live Edge Stats Row */}
                    <div className="playbook-stats-4">
                      <div className="playbook-stat-cell">
                        <span className="playbook-stat-label">Net P&amp;L</span>
                        <span
                          className={`playbook-stat-val ${
                            closedCount === 0
                              ? 'muted'
                              : net > 0
                                ? 'text-profit'
                                : net < 0
                                  ? 'text-loss'
                                  : ''
                          }`}
                        >
                          {closedCount === 0
                            ? formatCurrencyAmount(0, currency)
                            : formatCurrencyAmount(net, currency, { signed: true })}
                        </span>
                      </div>

                      <div className="playbook-stat-cell">
                        <span className="playbook-stat-label">Win Rate</span>
                        <span className="playbook-stat-val">
                          {closedCount > 0 ? `${winRate}%` : '—'}
                        </span>
                        <div className="playbook-wr-bar" aria-hidden="true">
                          <div
                            className={`playbook-wr-fill ${winRate >= 50 ? 'win' : 'loss'}`}
                            style={{
                              width: `${closedCount > 0 ? Math.min(100, Math.max(4, winRate)) : 0}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="playbook-stat-cell">
                        <span className="playbook-stat-label">Profit Factor</span>
                        <span className="playbook-stat-val">{pfDisplay}</span>
                      </div>

                      <div className="playbook-stat-cell">
                        <span className="playbook-stat-label">Trades</span>
                        <span className="playbook-stat-val">{a.totalTrades ?? 0}</span>
                      </div>
                    </div>

                    {/* Markets & Sessions Footer */}
                    <div className="playbook-card-footer">
                      <div className="playbook-footer-left">
                        {pairs.length > 0 && (
                          <div className="playbook-icon-stack">
                            {pairs.slice(0, 4).map((pair) => (
                              <span key={pair} className="playbook-stack-item" title={pair}>
                                <SymbolIcon symbol={pair} size={18} />
                              </span>
                            ))}
                            {pairs.length > 4 && (
                              <span className="playbook-stack-more">+{pairs.length - 4}</span>
                            )}
                          </div>
                        )}

                        {sessions.slice(0, 2).map((code) => {
                          const label = SESSION_DISPLAY_MAP[code] || code;
                          return (
                            <span key={code} className="playbook-session-mini">
                              {label}
                            </span>
                          );
                        })}
                        {sessions.length > 2 && (
                          <span className="playbook-session-mini">+{sessions.length - 2}</span>
                        )}
                      </div>

                      <div className="playbook-footer-right">
                        <span className="playbook-rules-pill">
                          {ruleCount} {ruleCount === 1 ? 'rule' : 'rules'}
                        </span>
                        <span className="playbook-open-cta">Open →</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {detailStrategy && (
        <StrategyDetailModal
          strategy={detailStrategy}
          currency={currency}
          onClose={() => setDetailStrategyId(null)}
          onEdit={() => openEditStrategy(detailStrategy)}
          onToggleArchive={() => handleToggleArchive(detailStrategy)}
          onDelete={() => handleDelete(detailStrategy)}
        />
      )}

      {showFormModal && (
        <StrategyFormModal
          strategy={editingStrategy}
          onClose={() => {
            setShowFormModal(false);
            setEditingStrategy(null);
          }}
          onSave={handleSaveForm}
        />
      )}
    </div>
  );
}

export default StrategiesPage;
