import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Info,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useAccounts } from '../context/AccountContext.jsx';
import { formatCurrencyAmount } from '../utils/formatters.js';

const READ_STORAGE_PREFIX = 'fj_notifications_read_';

function loadReadIds(userId) {
  try {
    const raw = localStorage.getItem(`${READ_STORAGE_PREFIX}${userId || 'anon'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveReadIds(userId, set) {
  try {
    localStorage.setItem(`${READ_STORAGE_PREFIX}${userId || 'anon'}`, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildWorkspaceAlerts({ accounts = [], evaluations = [], isDemoUser = false }) {
  const alerts = [];
  const evalByAcc = new Map((evaluations || []).map((e) => [e.accountId, e]));

  for (const acc of accounts) {
    if (acc.status === 'ARCHIVED') continue;

    if (acc.status === 'FAILED') {
      alerts.push({
        id: `failed-${acc.id}-${acc.propFirmRules?.resetCycle ?? 1}`,
        severity: 'CRITICAL',
        category: 'PROP_FIRM',
        title: `${acc.accountName} breached / failed`,
        detail:
          acc.propFirmRules?.failureReason ||
          'Drawdown or daily loss limit breached. Review execution log or trigger a challenge reset.',
        actionLabel: 'Inspect Prop Desk',
        to: acc.accountType === 'LIVE' || acc.accountType === 'DEMO' ? '/live-accounts' : '/prop-tracker',
        meta: acc.brokerOrFirmName || acc.currency,
      });
      continue;
    }

    if (acc.status === 'SUSPENDED') {
      alerts.push({
        id: `suspended-${acc.id}`,
        severity: 'WARNING',
        category: 'RISK_WARNING',
        title: `${acc.accountName} is suspended`,
        detail: 'Trading is paused on this account. Update status in Accounts when ready to resume.',
        actionLabel: 'Open Accounts',
        to: '/accounts',
        meta: acc.currency,
      });
    }

    const ev = evalByAcc.get(acc.id);
    if (ev) {
      if (ev.riskSignal === 'DANGER' || ev.riskSignal === 'CAUTION') {
        alerts.push({
          id: `dd-${acc.id}-${ev.riskSignal}`,
          severity: ev.riskSignal === 'DANGER' ? 'CRITICAL' : 'WARNING',
          category: 'RISK_WARNING',
          title: `${acc.accountName}: ${ev.riskSignal === 'DANGER' ? 'Drawdown Danger Zone' : 'Drawdown Caution'}`,
          detail: `Remaining daily buffer: ${formatCurrencyAmount(
            ev.dailyDrawdownRemaining ?? 0,
            acc.currency
          )} · Max DD room: ${formatCurrencyAmount(ev.overallDrawdownRemaining ?? 0, acc.currency)}.`,
          actionLabel: 'Open Prop Desk',
          to: '/prop-tracker',
          meta: ev.propFirmName || 'Prop Rulebook',
        });
      }

      if (ev.consistencyAnalysis && !ev.consistencyAnalysis.isPassing) {
        alerts.push({
          id: `consistency-${acc.id}-${ev.currentPhase}`,
          severity: 'WARNING',
          category: 'PROP_FIRM',
          title: `${acc.accountName}: Consistency rule above target`,
          detail: `Best day represents ${ev.consistencyAnalysis.bestDaySharePercent}% of total profit (cap ${ev.consistencyAnalysis.rulePercent}%). Need ${formatCurrencyAmount(
            ev.consistencyAnalysis.additionalProfitNeededToDilute ?? 0,
            acc.currency
          )} in distributed profit to dilute.`,
          actionLabel: 'View Dilution Math',
          to: '/prop-tracker',
          meta: 'Consistency',
        });
      }

      if (ev.currentPhase === 'FUNDED' || acc.accountType === 'PROP_FUNDED') {
        alerts.push({
          id: `funded-${acc.id}`,
          severity: 'SUCCESS',
          category: 'MILESTONE',
          title: `${acc.accountName} is Funded`,
          detail: `Active funded capital (${formatCurrencyAmount(
            acc.currentBalance,
            acc.currency
          )}). Track payouts and net cash ROI in Prop Desk.`,
          actionLabel: 'Log Payout',
          to: '/prop-tracker',
          meta: ev.propFirmName || 'Funded',
        });
      }
    }
  }

  if (isDemoUser) {
    alerts.push({
      id: 'demo-workspace-active',
      severity: 'INFO',
      category: 'SYSTEM',
      title: 'Demo Workspace Active',
      detail:
        'You are exploring seeded sample books (FTMO $100k & Personal Live $10k). Reset anytime from the top bar or Settings → Data.',
      actionLabel: 'Manage in Settings',
      to: '/settings',
      meta: 'Sandbox',
    });
  }

  return alerts;
}

const SEVERITY_META = {
  CRITICAL: { label: 'Critical', tagCls: 'tag-loss', Icon: AlertOctagon },
  WARNING: { label: 'Warning', tagCls: 'tag-caution', Icon: AlertTriangle },
  SUCCESS: { label: 'Milestone', tagCls: 'tag-profit', Icon: Trophy },
  INFO: { label: 'System', tagCls: 'tag-info', Icon: Info },
};

export default function NotificationsPage() {
  const { user, isDemoUser } = useAuth();
  const { accounts } = useAccounts();

  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL'); // ALL | UNREAD | CRITICAL | WARNING | INFO
  const [readIds, setReadIds] = useState(() => loadReadIds(user?.id));

  useEffect(() => {
    setReadIds(loadReadIds(user?.id));
  }, [user?.id]);

  const loadEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.propFirms.evaluations();
      setEvaluations(res.data?.evaluations || []);
    } catch {
      setEvaluations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvaluations();
  }, [loadEvaluations]);

  const allAlerts = useMemo(
    () => buildWorkspaceAlerts({ accounts, evaluations, isDemoUser }),
    [accounts, evaluations, isDemoUser]
  );

  const unreadCount = useMemo(
    () => allAlerts.filter((a) => !readIds.has(a.id)).length,
    [allAlerts, readIds]
  );

  const visibleAlerts = useMemo(() => {
    return allAlerts.filter((a) => {
      if (filter === 'UNREAD') return !readIds.has(a.id);
      if (filter === 'CRITICAL') return a.severity === 'CRITICAL';
      if (filter === 'WARNING') return a.severity === 'WARNING';
      if (filter === 'INFO') return a.severity === 'INFO' || a.severity === 'SUCCESS';
      return true;
    });
  }, [allAlerts, filter, readIds]);

  function toggleRead(id) {
    setReadIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveReadIds(user?.id, next);
      return next;
    });
  }

  function markAllRead() {
    const next = new Set(allAlerts.map((a) => a.id));
    setReadIds(next);
    saveReadIds(user?.id, next);
  }

  function clearReadState() {
    const next = new Set();
    setReadIds(next);
    saveReadIds(user?.id, next);
  }

  return (
    <div className="notif-layout">
      <header className="fx-module-banner is-prop fx-grain">
        <div>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-prop)' }}>
            Risk &amp; Rule Telemetry
          </span>
          <h2 className="fx-editorial" style={{ fontSize: '1.55rem', marginTop: 4 }}>
            Notifications &amp; Guardrail Feed
          </h2>
          <p className="muted" style={{ fontSize: '0.84rem', marginTop: 4, maxWidth: 560 }}>
            Live drawdown warnings, prop consistency alerts, funded promotions, and workspace notices
            monitored across your active books.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag mono-num">
            {unreadCount} unread / {allAlerts.length} total
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={markAllRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck size={14} />
            <span>Mark all read</span>
          </button>
          <Link to="/settings?tab=notifications" className="btn btn-ghost btn-sm">
            Alert Preferences →
          </Link>
        </div>
      </header>

      <div className="notif-controls">
        <div className="seg-control" role="tablist" aria-label="Filter notifications">
          {[
            { id: 'ALL', label: `All (${allAlerts.length})` },
            { id: 'UNREAD', label: `Unread (${unreadCount})` },
            {
              id: 'CRITICAL',
              label: `Critical (${allAlerts.filter((a) => a.severity === 'CRITICAL').length})`,
            },
            {
              id: 'WARNING',
              label: `Warnings (${allAlerts.filter((a) => a.severity === 'WARNING').length})`,
            },
            {
              id: 'INFO',
              label: `Milestones & Info (${
                allAlerts.filter((a) => a.severity === 'INFO' || a.severity === 'SUCCESS').length
              })`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`seg-btn ${filter === tab.id ? 'active' : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {readIds.size > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearReadState}>
            Show dismissed / reset read
          </button>
        )}
      </div>

      {loading && allAlerts.length === 0 ? (
        <div className="panel desk-empty">
          <div className="desk-empty-desc">Scanning account telemetry…</div>
        </div>
      ) : visibleAlerts.length === 0 ? (
        <section className="fx-zone-editorial desk-empty" style={{ padding: '48px 24px' }}>
          <div className="desk-empty-icon">
            <ShieldCheck size={18} className="tone-pos" />
          </div>
          <div className="desk-empty-title">
            {filter === 'UNREAD' ? 'All caught up' : 'No alerts in this category'}
          </div>
          <div className="desk-empty-desc">
            All monitored accounts are operating inside configured risk guardrails and prop firm
            drawdown thresholds.
          </div>
        </section>
      ) : (
        <div className="notif-stream">
          {visibleAlerts.map((item) => {
            const meta = SEVERITY_META[item.severity] || SEVERITY_META.INFO;
            const isRead = readIds.has(item.id);
            const stripeColor = isRead
              ? 'var(--border-hairline)'
              : item.severity === 'CRITICAL'
                ? 'var(--loss)'
                : item.severity === 'WARNING'
                  ? 'var(--warning)'
                  : item.severity === 'SUCCESS'
                    ? 'var(--profit)'
                    : 'var(--accent-primary)';
            return (
              <article
                key={item.id}
                className={`notif-item ${isRead ? 'is-read' : 'is-unread'} sev-${item.severity.toLowerCase()}`}
                style={{ borderLeft: `4px solid ${stripeColor}` }}
              >
                <div className="notif-item-icon">
                  <meta.Icon size={17} />
                </div>

                <div className="notif-item-body">
                  <div className="notif-item-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {!isRead && <span className="notif-unread-dot" aria-label="Unread" />}
                      <strong style={{ fontSize: '0.92rem' }}>{item.title}</strong>
                      <span className={`tag ${meta.tagCls}`}>{meta.label}</span>
                      {item.category && (
                        <span className="tag">{item.category.replace(/_/g, ' ')}</span>
                      )}
                      {item.meta && <span className="tag">{item.meta}</span>}
                    </div>
                  </div>
                  <p className="muted" style={{ fontSize: '0.82rem', lineHeight: 1.55, marginTop: 4 }}>
                    {item.detail}
                  </p>
                </div>

                <div className="notif-item-actions">
                  <Link to={item.to} className="btn btn-secondary btn-sm">
                    {item.actionLabel}
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => toggleRead(item.id)}
                    title={isRead ? 'Mark as unread' : 'Mark as read'}
                  >
                    {isRead ? <Bell size={13} /> : <Check size={13} />}
                    <span>{isRead ? 'Unread' : 'Acknowledge'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <aside className="desk-alert" style={{ marginTop: 4 }}>
        <Sparkles size={15} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent-primary)' }} />
        <span className="muted" style={{ fontSize: '0.78rem' }}>
          Risk and prop firm alerts reflect your recorded journal trades and configured account rules. Always verify live margin and equity directly with your broker or prop firm.
        </span>
      </aside>
    </div>
  );
}
