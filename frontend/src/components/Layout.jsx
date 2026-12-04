import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart2,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChevronDown,
  Command,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  Globe,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AGGREGATED_ACCOUNT_MODE, useAccounts } from '../context/AccountContext.jsx';
import BrandLogo from './BrandLogo.jsx';
import TradeFormModal from './TradeFormModal.jsx';
import { MeridianEmblem } from './illustrations/DeskIllustrations.jsx';
import { formatAccountTypeLabel, formatCurrencyAmount } from '../utils/formatters.js';

const NAV_GROUPS = [
  {
    title: 'Execution',
    items: [
      { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, tone: 'var(--accent-primary)' },
      { to: '/journal', label: 'Trade Ledger', Icon: BookOpen, tone: 'var(--brand-navy)' },
      { to: '/daily-journal', label: 'Daily Journal', Icon: NotebookPen, tone: 'var(--mod-journal)' },
      { to: '/calendar', label: 'Calendar', Icon: CalendarDays, tone: 'var(--mod-journal)' },
    ],
  },
  {
    title: 'Edge & R&D',
    items: [
      { to: '/analytics', label: 'Analytics Hub', Icon: BarChart2, tone: 'var(--mod-analytics)' },
      { to: '/strategies', label: 'Strategies', Icon: Target, tone: 'var(--mod-strategy)' },
      { to: '/backtest', label: 'Backtest Lab', Icon: FlaskConical, tone: 'var(--mod-lab)' },
    ],
  },
  {
    title: 'Capital & Prop',
    items: [
      { to: '/accounts', label: 'Accounts', Icon: Wallet, tone: 'var(--accent-primary)' },
      { to: '/prop-tracker', label: 'Prop Desk', Icon: Briefcase, tone: 'var(--mod-prop)' },
      { to: '/live-accounts', label: 'Personal Capital', Icon: Landmark, tone: 'var(--mod-capital)' },
    ],
  },
  {
    title: 'Records & Desk',
    items: [
      { to: '/reports', label: 'Reports & Exports', Icon: FileText, tone: 'var(--mod-analytics)' },
      { to: '/achievements', label: 'Achievements', Icon: Award, tone: 'var(--mod-vault)' },
      { to: '/notifications', label: 'Notifications', Icon: Bell, tone: 'var(--mod-prop)' },
      { to: '/settings', label: 'Settings', Icon: Settings, tone: 'var(--text-secondary)' },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/journal': 'Trade History',
  '/daily-journal': 'Daily Journal',
  '/trades': 'Trade History',
  '/strategies': 'Strategies',
  '/backtest': 'Backtesting',
  '/analytics': 'Analytics',
  '/prop-tracker': 'Prop Accounts',
  '/live-accounts': 'Personal Capital',
  '/achievements': 'Achievements',
  '/notifications': 'Notifications',
  '/settings': 'Settings',
  '/calendar': 'Trading Calendar',
  '/reports': 'Reports & Exports',
  '/accounts': 'Accounts',
};

const PAGE_REGISTERS = {
  '/dashboard': { label: 'Overview', tone: 'var(--accent-primary)' },
  '/journal': { label: 'Trades', tone: 'var(--accent-primary)' },
  '/trades': { label: 'Trades', tone: 'var(--accent-primary)' },
  '/daily-journal': { label: 'Journal', tone: 'var(--mod-journal)' },
  '/calendar': { label: 'Calendar', tone: 'var(--mod-journal)' },
  '/analytics': { label: 'Analytics', tone: 'var(--mod-analytics)' },
  '/strategies': { label: 'Playbooks', tone: 'var(--mod-strategy)' },
  '/backtest': { label: 'Backtest', tone: 'var(--mod-lab)' },
  '/prop-tracker': { label: 'Prop Firms', tone: 'var(--mod-prop)' },
  '/live-accounts': { label: 'Capital', tone: 'var(--mod-capital)' },
  '/accounts': { label: 'Accounts', tone: 'var(--accent-primary)' },
  '/reports': { label: 'Exports', tone: 'var(--mod-analytics)' },
  '/achievements': { label: 'Milestones', tone: 'var(--mod-vault)' },
  '/notifications': { label: 'Alerts', tone: 'var(--mod-prop)' },
  '/settings': { label: 'Settings', tone: 'var(--text-secondary)' },
};

function getCurrentMarketSessionUtc() {
  const hour = new Date().getUTCHours();
  if (hour >= 13 && hour < 17) return { label: 'London / NY Overlap', tone: 'pos' };
  if (hour >= 8 && hour < 13) return { label: 'London Session', tone: 'info' };
  if (hour >= 17 && hour < 22) return { label: 'New York PM', tone: 'info' };
  if (hour >= 0 && hour < 8) return { label: 'Asia / Tokyo', tone: 'caution' };
  return { label: 'Sydney Rollover', tone: 'muted' };
}

function isTypingTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export default function Layout() {
  const { user, preferences, isDemoUser, logout, resetDemo, updateProfile } = useAuth();
  const {
    accounts,
    selectedAccountId,
    selectedAccount,
    setSelectedAccountId,
    refreshAccounts,
  } = useAccounts();
  const location = useLocation();
  const navigate = useNavigate();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    Boolean(preferences?.sidebarCollapsedDefault)
  );
  const [resettingDemo, setResettingDemo] = useState(false);
  const [logTradeOpen, setLogTradeOpen] = useState(false);
  const [strategies, setStrategies] = useState([]);
  const [openMenu, setOpenMenu] = useState(null); // 'scope' | 'notifications' | 'profile' | null
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [privacyMode, setPrivacyMode] = useState(() => {
    try {
      return Boolean(preferences?.privacyMode) || localStorage.getItem('forex_journal_privacy_mode') === 'true';
    } catch {
      return Boolean(preferences?.privacyMode);
    }
  });
  const [marketSession, setMarketSession] = useState(() => getCurrentMarketSessionUtc());

  const topbarRef = useRef(null);
  const cmdInputRef = useRef(null);

  useEffect(() => {
    if (typeof preferences?.sidebarCollapsedDefault === 'boolean') {
      setSidebarCollapsed(preferences.sidebarCollapsedDefault);
    }
  }, [preferences?.sidebarCollapsedDefault]);

  useEffect(() => {
    if (typeof preferences?.privacyMode === 'boolean') {
      setPrivacyMode(preferences.privacyMode);
    }
  }, [preferences?.privacyMode]);

  useEffect(() => {
    const id = setInterval(() => setMarketSession(getCurrentMarketSessionUtc()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!preferences?.rememberLastRoute) return;
    if (
      location.pathname &&
      !['/login', '/register', '/'].includes(location.pathname)
    ) {
      try {
        localStorage.setItem('fj_last_route', location.pathname + location.search);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [preferences?.rememberLastRoute, location.pathname, location.search]);

  useEffect(() => {
    function handleOutsideClick(e) {
      if (topbarRef.current && !topbarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
        setOpenMenu(null);
        return;
      }
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setCmdOpen(false);
        return;
      }
      if (
        preferences?.enableShortcuts !== false &&
        !isTypingTarget(e.target) &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'n' &&
        !logTradeOpen &&
        !cmdOpen
      ) {
        e.preventDefault();
        handleOpenLogTrade();
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  });

  useEffect(() => {
    if (cmdOpen) {
      setCmdQuery('');
      setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  }, [cmdOpen]);

  async function handleOpenLogTrade() {
    setDrawerOpen(false);
    setOpenMenu(null);
    setCmdOpen(false);
    setLogTradeOpen(true);
    try {
      const res = await api.strategies.list();
      setStrategies(res.data?.strategies || []);
    } catch {
      setStrategies([]);
    }
  }

  async function handleSaveSidebarTrade(payload) {
    const res = await api.trades.create(payload);
    await refreshAccounts();
    window.dispatchEvent(new CustomEvent('forex-journal:trade-saved'));
    return res.data?.trades || (res.data?.trade ? [res.data.trade] : []);
  }

  async function handleResetDemo() {
    setResettingDemo(true);
    try {
      await resetDemo();
      await refreshAccounts();
      navigate(0);
    } finally {
      setResettingDemo(false);
    }
  }

  async function handleSwitchToRegister() {
    await logout();
    navigate('/register');
  }

  async function handleToggleTheme() {
    const current = String(user?.theme || 'LIGHT').toUpperCase();
    const isCurrentlyDark =
      current === 'DARK' ||
      (current === 'SYSTEM' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const nextTheme = isCurrentlyDark ? 'LIGHT' : 'DARK';
    try {
      await updateProfile({ theme: nextTheme });
    } catch {
      // Surfacing handled on SettingsPage
    }
  }

  async function handleTogglePrivacy() {
    const next = !privacyMode;
    setPrivacyMode(next);
    try {
      localStorage.setItem('forex_journal_privacy_mode', String(next));
    } catch {
      // Ignore storage error
    }
    window.dispatchEvent(new CustomEvent('forex-journal:privacy-changed', { detail: next }));
    try {
      await updateProfile({ preferences: { privacyMode: next } });
    } catch {
      // Non-blocking preference persistence
    }
  }

  const activeAccounts = useMemo(
    () => accounts.filter((acc) => acc.status !== 'ARCHIVED'),
    [accounts]
  );

  const derivedAlerts = useMemo(() => {
    const items = [];
    for (const acc of activeAccounts) {
      if (acc.status === 'FAILED') {
        items.push({
          id: `failed-${acc.id}`,
          tone: 'danger',
          title: `${acc.accountName} breached / failed`,
          detail: acc.propFirmRules?.failureReason || 'Rule limit reached. Review or reset challenge.',
          to: acc.accountType === 'LIVE' || acc.accountType === 'DEMO' ? '/live-accounts' : '/prop-tracker',
        });
      } else if (acc.status === 'SUSPENDED') {
        items.push({
          id: `suspended-${acc.id}`,
          tone: 'caution',
          title: `${acc.accountName} suspended`,
          detail: 'Trading paused on this account.',
          to: '/accounts',
        });
      }
    }
    if (isDemoUser) {
      items.push({
        id: 'demo-note',
        tone: 'info',
        title: 'Demo workspace active',
        detail: 'Sample data persists locally until you reset or create a free account.',
        to: '/dashboard',
      });
    }
    return items;
  }, [activeAccounts, isDemoUser]);

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    const navResults = ALL_NAV_ITEMS.filter(
      (item) => !q || item.label.toLowerCase().includes(q)
    ).map((item) => ({
      id: `nav-${item.to}`,
      label: item.label,
      meta: 'Page',
      Icon: item.Icon,
      onRun: () => {
        navigate(item.to);
        setCmdOpen(false);
      },
    }));

    const accountResults = activeAccounts
      .filter((acc) => !q || acc.accountName.toLowerCase().includes(q))
      .slice(0, 6)
      .map((acc) => ({
        id: `acc-${acc.id}`,
        label: `Scope: ${acc.accountName}`,
        meta: formatAccountTypeLabel(acc.accountType),
        Icon: Wallet,
        onRun: () => {
          setSelectedAccountId(acc.id);
          setCmdOpen(false);
        },
      }));

    const quickActions = [
      {
        id: 'action-log-trade',
        label: 'Log New Trade',
        meta: 'Shortcut N',
        Icon: Plus,
        keywords: 'log trade new execution',
        onRun: handleOpenLogTrade,
      },
      {
        id: 'action-toggle-theme',
        label: `Switch to ${String(user?.theme || 'LIGHT').toUpperCase() === 'DARK' ? 'Light' : 'Dark'} Mode`,
        meta: 'Appearance',
        Icon: Sun,
        keywords: 'theme dark light mode appearance',
        onRun: () => {
          handleToggleTheme();
          setCmdOpen(false);
        },
      },
      {
        id: 'action-toggle-privacy',
        label: privacyMode ? 'Disable Privacy Mask' : 'Enable Privacy Mask',
        meta: 'Privacy',
        Icon: privacyMode ? Eye : EyeOff,
        keywords: 'privacy mask hide amounts balances',
        onRun: () => {
          handleTogglePrivacy();
          setCmdOpen(false);
        },
      },
    ].filter((act) => !q || act.label.toLowerCase().includes(q) || act.keywords.includes(q));

    return [...quickActions, ...navResults, ...accountResults];
  }, [cmdQuery, activeAccounts, navigate, setSelectedAccountId, user?.theme, privacyMode]);

  const userInitial = String(user?.displayName || 'T').trim().charAt(0).toUpperCase();
  const rawTheme = String(user?.theme || 'LIGHT').toUpperCase();
  const isDark =
    rawTheme === 'DARK' ||
    (rawTheme === 'SYSTEM' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const pageTitle = PAGE_TITLES[location.pathname] || 'Execution Desk';
  const pageRegister = PAGE_REGISTERS[location.pathname] || null;
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const scopeLabel =
    selectedAccountId === AGGREGATED_ACCOUNT_MODE || !selectedAccount
      ? `All Active (${activeAccounts.length})`
      : selectedAccount.accountName;

  const hasDangerAlert = derivedAlerts.some((a) => a.tone === 'danger');

  return (
    <div className="desk-shell">
      {drawerOpen && (
        <div
          className="desk-rail-backdrop"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`desk-rail no-print ${drawerOpen ? 'open' : ''} ${
          sidebarCollapsed ? 'collapsed' : ''
        }`}
        aria-label="Workspace navigation"
      >
        <div className="desk-rail-top">
          <Link to="/dashboard" className="desk-brand" title="Forex Journal">
            <MeridianEmblem size={28} />
            {!sidebarCollapsed && (
              <span className="desk-brand-wordmark">
                <span className="desk-brand-label">Forex Journal</span>
                <span className="desk-brand-sub">Trading Workspace</span>
              </span>
            )}
          </Link>

          <button
            type="button"
            className="desk-rail-toggle"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            title={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        <nav className="desk-rail-scroll" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="desk-nav-group">
              <div className="desk-nav-group-title">{group.title}</div>
              {group.items.map(({ to, label, Icon, tone }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) => `desk-nav-link ${isActive ? 'active' : ''}`}
                  style={{ '--nav-tone': tone }}
                  onClick={() => setDrawerOpen(false)}
                  title={sidebarCollapsed ? label : undefined}
                >
                  <Icon className="desk-nav-icon" aria-hidden="true" />
                  {!sidebarCollapsed && <span className="desk-nav-label">{label}</span>}
                  {!sidebarCollapsed && to === '/notifications' && derivedAlerts.length > 0 && (
                    <span className={`desk-nav-count ${hasDangerAlert ? 'danger' : ''}`}>
                      {derivedAlerts.length}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="desk-rail-footer">
          {!sidebarCollapsed && (
            <div className="desk-rail-pulse">
              <span className="desk-rail-pulse-label">
                <Globe size={11} aria-hidden="true" />
                <span>{marketSession.label}</span>
              </span>
              <span className="mono-num muted" style={{ fontSize: '0.68rem' }}>
                {activeAccounts.length} active
              </span>
            </div>
          )}

          <div className="desk-rail-user" title={user?.displayName || 'Trader'}>
            <div className="desk-rail-user-info">
              <span className="desk-avatar" style={{ overflow: 'hidden' }}>
                {user?.avatarUrl || preferences?.avatarDataUrl ? (
                  <img
                    src={user?.avatarUrl || preferences?.avatarDataUrl}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
                  />
                ) : (
                  userInitial
                )}
              </span>
              {!sidebarCollapsed && (
                <div style={{ minWidth: 0 }}>
                  <div className="desk-user-name">{user?.displayName || 'Trader'}</div>
                  <span className="desk-user-sub">{user?.reportingCurrency || 'USD'} Account</span>
                </div>
              )}
            </div>
            {!sidebarCollapsed && (
              <button
                type="button"
                className="desk-rail-toggle"
                onClick={logout}
                title="Log Out"
                aria-label="Log Out"
              >
                <LogOut size={14} />
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="desk-main">
        <header className="desk-topbar no-print" ref={topbarRef}>
          <div className="desk-topbar-left">
            <button
              type="button"
              className="desk-mobile-menu-btn"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label="Open menu"
            >
              <Menu size={16} />
            </button>

            <div className="desk-breadcrumb">
              <h1 className="desk-page-title">{pageTitle}</h1>
              {pageRegister && (
                <span className="desk-route-badge">
                  <span
                    className="desk-route-dot"
                    style={{ background: pageRegister.tone }}
                    aria-hidden="true"
                  />
                  <span>{pageRegister.label}</span>
                </span>
              )}
              <span className="desk-page-date">{formattedDate}</span>
            </div>

            <div className="desk-scope-anchor">
              <button
                type="button"
                className="desk-scope-btn"
                onClick={() => setOpenMenu((prev) => (prev === 'scope' ? null : 'scope'))}
                aria-expanded={openMenu === 'scope'}
                aria-label="Switch active account scope"
              >
                {selectedAccount ? (
                  <BrandLogo
                    name={
                      selectedAccount.brokerOrFirmName ||
                      (selectedAccount.accountType === 'LIVE' ||
                      selectedAccount.accountType === 'DEMO'
                        ? 'LIVE_ACCOUNT'
                        : 'PROP_ACCOUNT')
                    }
                    size={15}
                  />
                ) : (
                  <span className="desk-scope-dot" aria-hidden="true" />
                )}
                <span>{scopeLabel}</span>
                <ChevronDown size={13} className="muted" />
              </button>

              {openMenu === 'scope' && (
                <div className="desk-dropdown left" role="menu" aria-label="Account scope">
                  <div className="desk-dropdown-head">
                    <span>Active Account Scope</span>
                    <span className="tag">{activeAccounts.length} active</span>
                  </div>
                  <button
                    type="button"
                    className={`desk-dropdown-item ${
                      selectedAccountId === AGGREGATED_ACCOUNT_MODE ? 'active' : ''
                    }`}
                    onClick={() => {
                      setSelectedAccountId(AGGREGATED_ACCOUNT_MODE);
                      setOpenMenu(null);
                    }}
                  >
                    <span>All Active Accounts</span>
                    <span className="mono-num muted">{activeAccounts.length}</span>
                  </button>

                  {activeAccounts.length > 0 && (
                    <>
                      <div className="desk-dropdown-section">Accounts</div>
                      {activeAccounts.map((acc) => {
                        const pnl = Number(acc.netProfitLoss || 0);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            className={`desk-dropdown-item ${
                              selectedAccountId === acc.id ? 'active' : ''
                            }`}
                            onClick={() => {
                              setSelectedAccountId(acc.id);
                              setOpenMenu(null);
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <BrandLogo
                                name={
                                  acc.brokerOrFirmName ||
                                  (acc.accountType === 'LIVE' || acc.accountType === 'DEMO'
                                    ? 'LIVE_ACCOUNT'
                                    : 'PROP_ACCOUNT')
                                }
                                size={18}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {acc.accountName}
                              </span>
                            </span>
                            <span
                              className={`mono-num ${
                                pnl > 0 ? 'tone-pos' : pnl < 0 ? 'tone-neg' : 'muted'
                              }`}
                              style={{ fontSize: '0.75rem' }}
                            >
                              {privacyMode
                                ? '••••'
                                : `${pnl > 0 ? '+' : ''}${formatCurrencyAmount(pnl, acc.currency)}`}
                            </span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="desk-topbar-right">
            {isDemoUser && (
              <div className="desk-demo-chip" role="region" aria-label="Demo workspace status">
                <span className="desk-demo-label">Demo Mode</span>
                <button type="button" onClick={handleResetDemo} disabled={resettingDemo}>
                  {resettingDemo ? 'Resetting…' : 'Reset'}
                </button>
                <button type="button" onClick={handleSwitchToRegister}>
                  Sign Up
                </button>
              </div>
            )}

            <button
              type="button"
              className="desk-cmd-trigger"
              onClick={() => setCmdOpen(true)}
              title="Command palette (Ctrl+K)"
              aria-label="Open command palette"
            >
              <Command size={13} />
              <span className="desk-cmd-trigger-text">Quick Jump</span>
              <kbd>⌘K</kbd>
            </button>

            <button
              type="button"
              className={`desk-icon-btn ${privacyMode ? 'is-active' : ''}`}
              onClick={handleTogglePrivacy}
              title={privacyMode ? 'Disable Privacy Mask' : 'Hide Balances (Privacy Mask)'}
              aria-label="Toggle privacy mask"
              aria-pressed={privacyMode}
            >
              {privacyMode ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>

            <button
              type="button"
              className="desk-icon-btn"
              onClick={handleToggleTheme}
              title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
              aria-label="Toggle theme"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <div className="desk-popover-anchor">
              <button
                type="button"
                className="desk-icon-btn"
                onClick={() =>
                  setOpenMenu((prev) => (prev === 'notifications' ? null : 'notifications'))
                }
                aria-label="Risk & workspace alerts"
                aria-expanded={openMenu === 'notifications'}
              >
                <Bell size={15} />
                {derivedAlerts.length > 0 && (
                  <span
                    className={`desk-alert-badge ${hasDangerAlert ? 'danger' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </button>

              {openMenu === 'notifications' && (
                <div className="desk-dropdown" role="region" aria-label="Alerts">
                  <div className="desk-dropdown-head">
                    <span>Desk Alerts</span>
                    <Link
                      to="/notifications"
                      style={{ fontSize: '0.73rem' }}
                      onClick={() => setOpenMenu(null)}
                    >
                      Open Center →
                    </Link>
                  </div>
                  {derivedAlerts.length === 0 ? (
                    <p className="muted" style={{ fontSize: '0.78rem', padding: '6px 8px' }}>
                      All accounts healthy — no breached limits or alerts.
                    </p>
                  ) : (
                    derivedAlerts.map((item) => (
                      <Link
                        key={item.id}
                        to={item.to}
                        className="desk-dropdown-item"
                        style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}
                        onClick={() => setOpenMenu(null)}
                      >
                        <strong style={{ fontSize: '0.78rem' }}>{item.title}</strong>
                        <span className="muted" style={{ fontSize: '0.73rem' }}>
                          {item.detail}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleOpenLogTrade}
              title="Log trade (N)"
            >
              <Plus size={14} />
              <span>Log Trade</span>
              <span className="desk-shortcut-hint">N</span>
            </button>

            <div className="desk-popover-anchor">
              <button
                type="button"
                className="desk-icon-btn"
                onClick={() => setOpenMenu((prev) => (prev === 'profile' ? null : 'profile'))}
                aria-label="Profile menu"
                aria-expanded={openMenu === 'profile'}
                style={{ overflow: 'hidden' }}
              >
                {user?.avatarUrl || preferences?.avatarDataUrl ? (
                  <img
                    src={user?.avatarUrl || preferences?.avatarDataUrl}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
                  />
                ) : (
                  <span className="mono-num" style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                    {userInitial}
                  </span>
                )}
              </button>

              {openMenu === 'profile' && (
                <div className="desk-dropdown" role="menu" aria-label="Profile menu">
                  <div style={{ padding: '6px 8px 8px', borderBottom: '1px solid var(--border-hairline)', marginBottom: 6 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{user?.displayName}</div>
                    <div className="muted" style={{ fontSize: '0.74rem' }}>
                      {user?.email || `${user?.reportingCurrency || 'USD'} Trader`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="desk-dropdown-item"
                    onClick={handleToggleTheme}
                  >
                    <span>Switch to {isDark ? 'Light Mode' : 'Dark Mode'}</span>
                    {isDark ? <Sun size={14} /> : <Moon size={14} />}
                  </button>
                  <Link
                    to="/settings"
                    className="desk-dropdown-item"
                    onClick={() => setOpenMenu(null)}
                  >
                    <span>Profile &amp; Settings</span>
                    <SlidersHorizontal size={14} />
                  </Link>
                  <button
                    type="button"
                    className="desk-dropdown-item danger"
                    onClick={logout}
                  >
                    <span>Log Out</span>
                    <LogOut size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="desk-content">
          <div key={location.pathname} className="fx-route-enter">
            <Outlet context={{ privacyMode }} />
          </div>
        </main>
      </div>

      {/* Mobile Primary Bottom Navigation */}
      <nav className="desk-mobile-tabbar no-print" aria-label="Mobile quick navigation">
        <NavLink
          to="/dashboard"
          className={({ isActive }) => `desk-mobile-tab ${isActive ? 'active' : ''}`}
        >
          <LayoutDashboard size={17} />
          <span>Desk</span>
        </NavLink>
        <NavLink
          to="/journal"
          className={({ isActive }) => `desk-mobile-tab ${isActive ? 'active' : ''}`}
        >
          <BookOpen size={17} />
          <span>Trades</span>
        </NavLink>
        <button
          type="button"
          className="desk-mobile-tab"
          onClick={handleOpenLogTrade}
          style={{ color: 'var(--accent-primary)', fontWeight: 600 }}
        >
          <Plus size={18} />
          <span>Log</span>
        </button>
        <NavLink
          to="/analytics"
          className={({ isActive }) => `desk-mobile-tab ${isActive ? 'active' : ''}`}
        >
          <BarChart2 size={17} />
          <span>Analytics</span>
        </NavLink>
        <button
          type="button"
          className="desk-mobile-tab"
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={17} />
          <span>More</span>
        </button>
      </nav>

      {/* Command Palette (Ctrl/Cmd + K) */}
      {cmdOpen && (
        <div
          className="desk-cmd-backdrop"
          onClick={() => setCmdOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <div className="desk-cmd-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 14 }}>
              <Search size={15} className="muted" />
              <input
                ref={cmdInputRef}
                type="text"
                className="desk-cmd-input"
                placeholder="Jump to page, switch account scope, toggle theme, or log a trade…"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
              />
            </div>
            <div className="desk-cmd-list">
              {cmdMatches.length === 0 ? (
                <div className="muted" style={{ padding: '16px', fontSize: '0.8rem', textAlign: 'center' }}>
                  No matching commands or pages.
                </div>
              ) : (
                cmdMatches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="desk-dropdown-item"
                    onClick={item.onRun}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <item.Icon size={15} className="muted" />
                      <span>{item.label}</span>
                    </span>
                    <span className="tag">{item.meta}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {logTradeOpen && (
        <TradeFormModal
          accounts={accounts}
          strategies={strategies}
          defaultAccountId={selectedAccountId}
          onClose={() => setLogTradeOpen(false)}
          onSave={handleSaveSidebarTrade}
        />
      )}
    </div>
  );
}
