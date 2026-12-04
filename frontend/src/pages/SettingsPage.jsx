import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Clock, Search, X } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useAccounts } from '../context/AccountContext.jsx';
import {
  ALL_SETTINGS_ITEMS,
  DEFAULT_APP_PREFS,
  DEFAULT_NOTIFICATIONS_PREFS,
  LEGACY_TAB_MAP,
  SETTINGS_GROUPS,
  SETTINGS_SEARCH_INDEX,
  formatLiveClock,
} from '../components/settings/settingsConstants.js';
import PersonalProfileSection from '../components/settings/PersonalProfileSection.jsx';
import SecuritySessionsSection from '../components/settings/SecuritySessionsSection.jsx';
import AccountRegionalSection from '../components/settings/AccountRegionalSection.jsx';
import AppearanceStudioSection from '../components/settings/AppearanceStudioSection.jsx';
import NotificationsSection from '../components/settings/NotificationsSection.jsx';
import AppPreferencesSection from '../components/settings/AppPreferencesSection.jsx';
import DataVaultSection from '../components/settings/DataVaultSection.jsx';
import HelpAboutSection from '../components/settings/HelpAboutSection.jsx';

function resolveTabId(rawParam) {
  if (!rawParam) return 'profile';
  if (ALL_SETTINGS_ITEMS.some((i) => i.id === rawParam)) return rawParam;
  if (LEGACY_TAB_MAP[rawParam]) return LEGACY_TAB_MAP[rawParam];
  return 'profile';
}

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    preferences,
    isDemoUser,
    updateProfile,
    changePassword,
    setInitialPassword,
    requestEmailChange,
    confirmEmailChange,
    cancelEmailChange,
    unlinkGoogle,
    deleteAccount,
    resetDemo,
    logout,
    logoutAll,
    previewAppearance,
    clearAppearancePreview,
  } = useAuth();
  const { accounts, refreshAccounts } = useAccounts();

  const [activeTab, setActiveTab] = useState(() => resolveTabId(searchParams.get('tab')));
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedKey, setHighlightedKey] = useState(null);
  const searchInputRef = useRef(null);

  // 1. Personal Profile Draft
  const [avatarDataUrl, setAvatarDataUrl] = useState(preferences.avatarDataUrl || '');
  const [firstName, setFirstName] = useState(preferences.firstName || '');
  const [lastName, setLastName] = useState(preferences.lastName || '');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(preferences.bio || '');
  const [country, setCountry] = useState(preferences.country || '');
  const [location, setLocation] = useState(preferences.location || '');

  // 2. Account & Security Draft
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);

  // 3. Regional Preferences Draft
  const [reportingCurrency, setReportingCurrency] = useState(user?.reportingCurrency || 'USD');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [dateFormat, setDateFormat] = useState(preferences.dateFormat || 'YYYY-MM-DD');
  const [timeFormat, setTimeFormat] = useState(preferences.timeFormat || '24h');
  const [weekStartsOn, setWeekStartsOn] = useState(preferences.weekStartsOn || 'MONDAY');
  const [numberFormat, setNumberFormat] = useState(preferences.numberFormat || 'EN_US');
  const [clockText, setClockText] = useState(() =>
    formatLiveClock(user?.timezone, preferences.timeFormat === '12h')
  );

  // 4. Appearance & Themes Draft
  const [theme, setTheme] = useState(String(user?.theme || 'LIGHT').toUpperCase());
  const [colorTheme, setColorTheme] = useState(preferences.colorTheme || 'slate');
  const [accentColor, setAccentColor] = useState(preferences.accentColor || 'theme');
  const [density, setDensity] = useState(preferences.density || 'comfortable');
  const [fontSize, setFontSize] = useState(preferences.fontSize || 'md');
  const [fontFamily, setFontFamily] = useState(preferences.fontFamily || 'inter');
  const [borderRadius, setBorderRadius] = useState(preferences.borderRadius || 'balanced');
  const [sidebarCollapsedDefault, setSidebarCollapsedDefault] = useState(
    Boolean(preferences.sidebarCollapsedDefault)
  );
  const [reducedMotion, setReducedMotion] = useState(Boolean(preferences.reducedMotion));
  const [highContrast, setHighContrast] = useState(Boolean(preferences.highContrast));
  const [colorBlindMode, setColorBlindMode] = useState(Boolean(preferences.colorBlindMode));

  // 5. Notifications Draft
  const [notifPrefs, setNotifPrefs] = useState({
    ...DEFAULT_NOTIFICATIONS_PREFS,
    ...(preferences.notifications || {}),
  });

  // 6. Application Preferences Draft
  const [appPrefs, setAppPrefs] = useState({
    ...DEFAULT_APP_PREFS,
    defaultLandingRoute: preferences.defaultLandingRoute || DEFAULT_APP_PREFS.defaultLandingRoute,
    defaultDashboardView: preferences.defaultDashboardView || DEFAULT_APP_PREFS.defaultDashboardView,
    defaultCalendarView: preferences.defaultCalendarView || DEFAULT_APP_PREFS.defaultCalendarView,
    rememberLastRoute: Boolean(preferences.rememberLastRoute),
    autosaveDrafts: preferences.autosaveDrafts !== false,
    confirmBeforeDelete: preferences.confirmBeforeDelete !== false,
    defaultPaginationSize: String(preferences.defaultPaginationSize || DEFAULT_APP_PREFS.defaultPaginationSize),
    enableShortcuts: preferences.enableShortcuts !== false,
    defaultMetricUnit: preferences.defaultMetricUnit || DEFAULT_APP_PREFS.defaultMetricUnit,
    defaultTradeView: preferences.journalWorkflow?.defaultTradeView || DEFAULT_APP_PREFS.defaultTradeView,
  });

  // 7. Data & Privacy State
  const [privacyMode, setPrivacyMode] = useState(Boolean(preferences.privacyMode));
  const [workspaceStats, setWorkspaceStats] = useState(null);
  const [exportBusy, setExportBusy] = useState('');
  const [saving, setSaving] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [dangerConfirm, setDangerConfirm] = useState(null); // null | 'FACTORY' | 'DEMO'
  const [statusMsg, setStatusMsg] = useState(null);
  const [error, setError] = useState(null);

  function resetDraftFromUser() {
    if (!user) return;
    const p = user.preferences || {};

    setAvatarDataUrl(p.avatarDataUrl || '');
    setFirstName(p.firstName || '');
    setLastName(p.lastName || '');
    setDisplayName(user.displayName || '');
    setBio(p.bio || '');
    setCountry(p.country || '');
    setLocation(p.location || '');

    setReportingCurrency(user.reportingCurrency || 'USD');
    setTimezone(user.timezone || 'UTC');
    setDateFormat(p.dateFormat || 'YYYY-MM-DD');
    setTimeFormat(p.timeFormat || '24h');
    setWeekStartsOn(p.weekStartsOn || 'MONDAY');
    setNumberFormat(p.numberFormat || 'EN_US');

    setTheme(String(user.theme || 'LIGHT').toUpperCase());
    setColorTheme(p.colorTheme || 'slate');
    setAccentColor(p.accentColor || 'theme');
    setDensity(p.density || 'comfortable');
    setFontSize(p.fontSize || 'md');
    setFontFamily(p.fontFamily || 'inter');
    setBorderRadius(p.borderRadius || 'balanced');
    setSidebarCollapsedDefault(Boolean(p.sidebarCollapsedDefault));
    setReducedMotion(Boolean(p.reducedMotion));
    setHighContrast(Boolean(p.highContrast));
    setColorBlindMode(Boolean(p.colorBlindMode));

    setNotifPrefs({ ...DEFAULT_NOTIFICATIONS_PREFS, ...(p.notifications || {}) });

    setAppPrefs({
      ...DEFAULT_APP_PREFS,
      defaultLandingRoute: p.defaultLandingRoute || DEFAULT_APP_PREFS.defaultLandingRoute,
      defaultDashboardView: p.defaultDashboardView || DEFAULT_APP_PREFS.defaultDashboardView,
      defaultCalendarView: p.defaultCalendarView || DEFAULT_APP_PREFS.defaultCalendarView,
      rememberLastRoute: Boolean(p.rememberLastRoute),
      autosaveDrafts: p.autosaveDrafts !== false,
      confirmBeforeDelete: p.confirmBeforeDelete !== false,
      defaultPaginationSize: String(p.defaultPaginationSize || DEFAULT_APP_PREFS.defaultPaginationSize),
      enableShortcuts: p.enableShortcuts !== false,
      defaultMetricUnit: p.defaultMetricUnit || DEFAULT_APP_PREFS.defaultMetricUnit,
      defaultTradeView: p.journalWorkflow?.defaultTradeView || DEFAULT_APP_PREFS.defaultTradeView,
    });

    setPrivacyMode(Boolean(p.privacyMode));
    clearAppearancePreview();
  }

  useEffect(() => {
    resetDraftFromUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param) {
      setActiveTab(resolveTabId(param));
    }
    const authErr = searchParams.get('auth_error');
    const authMsg = searchParams.get('auth_message');
    if (authErr || authMsg) {
      setError(authMsg || 'Unable to connect Google account.');
    } else if (searchParams.get('google_linked') === '1') {
      setStatusMsg('Google Sign-In connected to your account.');
    }
  }, [searchParams]);

  useEffect(() => {
    setClockText(formatLiveClock(timezone, timeFormat === '12h'));
    const id = setInterval(
      () => setClockText(formatLiveClock(timezone, timeFormat === '12h')),
      1000
    );
    return () => clearInterval(id);
  }, [timezone, timeFormat]);

  // Global live preview whenever user customizes Appearance & Themes controls
  useEffect(() => {
    if (activeTab !== 'appearance') return undefined;
    previewAppearance({
      theme,
      colorTheme,
      accentColor,
      density,
      fontSize,
      fontFamily,
      borderRadius,
      reducedMotion,
      highContrast,
      colorBlindMode,
      privacyMode,
    });
  }, [
    activeTab,
    theme,
    colorTheme,
    accentColor,
    density,
    fontSize,
    fontFamily,
    borderRadius,
    reducedMotion,
    highContrast,
    colorBlindMode,
    privacyMode,
    previewAppearance,
  ]);

  useEffect(() => {
    return () => {
      clearAppearancePreview();
    };
  }, [clearAppearancePreview]);

  useEffect(() => {
    function handleSlashKey(e) {
      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', handleSlashKey);
    return () => window.removeEventListener('keydown', handleSlashKey);
  }, []);

  useEffect(() => {
    if (!highlightedKey) return undefined;
    const timer = setTimeout(() => {
      const el = document.querySelector(`[data-setting-row="${highlightedKey}"]`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [highlightedKey, activeTab]);

  useEffect(() => {
    if (activeTab !== 'data' || workspaceStats) return undefined;
    let cancelled = false;
    Promise.all([
      api.strategies.list().catch(() => ({ data: { strategies: [] } })),
      api.backtests.list().catch(() => ({ data: { sessions: [] } })),
      api.achievements.list().catch(() => ({ data: { achievements: [] } })),
    ]).then(([strRes, btRes, achRes]) => {
      if (cancelled) return;
      const totalTrades = accounts.reduce(
        (sum, acc) => sum + Number(acc.totalClosedTrades ?? 0) + Number(acc.openTradesCount ?? 0),
        0
      );
      setWorkspaceStats({
        accounts: accounts.length,
        strategies: (strRes.data?.strategies || []).length,
        backtests: (btRes.data?.sessions || []).length,
        achievements: (achRes.data?.achievements || achRes.data?.items || []).length,
        trades: totalTrades,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, workspaceStats, accounts]);

  const isDirty = useMemo(() => {
    if (!user) return false;
    const p = user.preferences || {};

    if (activeTab === 'profile') {
      return (
        avatarDataUrl !== (p.avatarDataUrl || '') ||
        firstName.trim() !== String(p.firstName || '').trim() ||
        lastName.trim() !== String(p.lastName || '').trim() ||
        displayName.trim() !== String(user.displayName || '').trim() ||
        bio.trim() !== String(p.bio || '').trim() ||
        country.trim() !== String(p.country || '').trim() ||
        location.trim() !== String(p.location || '').trim()
      );
    }
    if (activeTab === 'security') {
      return false;
    }
    if (activeTab === 'regional') {
      return (
        reportingCurrency !== (user.reportingCurrency || 'USD') ||
        timezone !== (user.timezone || 'UTC') ||
        dateFormat !== (p.dateFormat || 'YYYY-MM-DD') ||
        timeFormat !== (p.timeFormat || '24h') ||
        weekStartsOn !== (p.weekStartsOn || 'MONDAY') ||
        numberFormat !== (p.numberFormat || 'EN_US')
      );
    }
    if (activeTab === 'appearance') {
      return (
        theme !== String(user.theme || 'LIGHT').toUpperCase() ||
        colorTheme !== (p.colorTheme || 'slate') ||
        accentColor !== (p.accentColor || 'theme') ||
        density !== (p.density || 'comfortable') ||
        fontSize !== (p.fontSize || 'md') ||
        fontFamily !== (p.fontFamily || 'inter') ||
        borderRadius !== (p.borderRadius || 'balanced') ||
        sidebarCollapsedDefault !== Boolean(p.sidebarCollapsedDefault) ||
        reducedMotion !== Boolean(p.reducedMotion) ||
        highContrast !== Boolean(p.highContrast) ||
        colorBlindMode !== Boolean(p.colorBlindMode)
      );
    }
    if (activeTab === 'notifications') {
      const savedNotif = { ...DEFAULT_NOTIFICATIONS_PREFS, ...(p.notifications || {}) };
      return JSON.stringify(notifPrefs) !== JSON.stringify(savedNotif);
    }
    if (activeTab === 'preferences') {
      return (
        appPrefs.defaultLandingRoute !== (p.defaultLandingRoute || DEFAULT_APP_PREFS.defaultLandingRoute) ||
        appPrefs.defaultDashboardView !== (p.defaultDashboardView || DEFAULT_APP_PREFS.defaultDashboardView) ||
        appPrefs.defaultCalendarView !== (p.defaultCalendarView || DEFAULT_APP_PREFS.defaultCalendarView) ||
        appPrefs.rememberLastRoute !== Boolean(p.rememberLastRoute) ||
        appPrefs.autosaveDrafts !== (p.autosaveDrafts !== false) ||
        appPrefs.confirmBeforeDelete !== (p.confirmBeforeDelete !== false) ||
        String(appPrefs.defaultPaginationSize) !== String(p.defaultPaginationSize || DEFAULT_APP_PREFS.defaultPaginationSize) ||
        appPrefs.enableShortcuts !== (p.enableShortcuts !== false) ||
        appPrefs.defaultMetricUnit !== (p.defaultMetricUnit || DEFAULT_APP_PREFS.defaultMetricUnit) ||
        appPrefs.defaultTradeView !== (p.journalWorkflow?.defaultTradeView || DEFAULT_APP_PREFS.defaultTradeView) ||
        sidebarCollapsedDefault !== Boolean(p.sidebarCollapsedDefault)
      );
    }
    return false;
  }, [
    user,
    activeTab,
    avatarDataUrl,
    firstName,
    lastName,
    displayName,
    bio,
    country,
    location,
    isDemoUser,
    reportingCurrency,
    timezone,
    dateFormat,
    timeFormat,
    weekStartsOn,
    numberFormat,
    theme,
    colorTheme,
    accentColor,
    density,
    fontSize,
    fontFamily,
    borderRadius,
    sidebarCollapsedDefault,
    reducedMotion,
    highContrast,
    colorBlindMode,
    notifPrefs,
    appPrefs,
  ]);

  function clearFeedback() {
    setError(null);
    setStatusMsg(null);
  }

  function handleTabChange(nextId, focusRowKey = null) {
    clearFeedback();
    setConfirmLogoutAll(false);
    setDangerConfirm(null);
    if (activeTab === 'appearance' && resolveTabId(nextId) !== 'appearance') {
      clearAppearancePreview();
    }
    const resolved = resolveTabId(nextId);
    setActiveTab(resolved);
    setSearchParams({ tab: resolved }, { replace: true });
    if (focusRowKey) {
      setHighlightedKey(focusRowKey);
      setTimeout(() => setHighlightedKey(null), 1800);
    }
  }

  function handleDetectTimezone() {
    clearFeedback();
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    } catch {
      // Unsupported Intl fallback
    }
  }

  async function savePatch(payload, message) {
    setSaving(true);
    clearFeedback();
    try {
      await updateProfile(payload);
      setStatusMsg(message);
    } catch (err) {
      setError(err.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveActiveSection() {
    if (activeTab === 'profile') {
      const cleanName = displayName.trim();
      if (cleanName.length < 2) {
        setError('Display name must be at least 2 characters.');
        return;
      }
      await savePatch(
        {
          displayName: cleanName,
          preferences: {
            avatarDataUrl,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            bio: bio.trim(),
            country: country.trim(),
            location: location.trim(),
          },
        },
        'Personal profile updated and saved.'
      );
    } else if (activeTab === 'regional') {
      await savePatch(
        {
          reportingCurrency,
          timezone,
          preferences: {
            dateFormat,
            timeFormat,
            weekStartsOn,
            numberFormat,
          },
        },
        'Regional timezone & formatting preferences saved.'
      );
    } else if (activeTab === 'appearance') {
      await savePatch(
        {
          theme,
          preferences: {
            colorTheme,
            accentColor,
            density,
            fontSize,
            fontFamily,
            borderRadius,
            sidebarCollapsedDefault,
            reducedMotion,
            highContrast,
            colorBlindMode,
          },
        },
        'Appearance & global theme saved across your workspace.'
      );
    } else if (activeTab === 'notifications') {
      await savePatch(
        {
          preferences: {
            notifications: notifPrefs,
          },
        },
        'Notification preferences saved.'
      );
    } else if (activeTab === 'preferences') {
      const existingJrn = user?.preferences?.journalWorkflow || {};
      await savePatch(
        {
          preferences: {
            defaultLandingRoute: appPrefs.defaultLandingRoute,
            defaultDashboardView: appPrefs.defaultDashboardView,
            defaultCalendarView: appPrefs.defaultCalendarView,
            rememberLastRoute: appPrefs.rememberLastRoute,
            autosaveDrafts: appPrefs.autosaveDrafts,
            confirmBeforeDelete: appPrefs.confirmBeforeDelete,
            defaultPaginationSize: appPrefs.defaultPaginationSize,
            enableShortcuts: appPrefs.enableShortcuts,
            defaultMetricUnit: appPrefs.defaultMetricUnit,
            sidebarCollapsedDefault,
            journalWorkflow: {
              ...existingJrn,
              defaultTradeView: appPrefs.defaultTradeView,
            },
          },
        },
        'Application workspace preferences saved.'
      );
    }
  }

  async function handleTogglePrivacyMode(nextVal) {
    setPrivacyMode(nextVal);
    await savePatch(
      { preferences: { privacyMode: nextVal } },
      nextVal ? 'Privacy Mask enabled workspace-wide.' : 'Balances visible workspace-wide.'
    );
    window.dispatchEvent(new CustomEvent('forex-journal:privacy-changed', { detail: nextVal }));
  }

  async function handleExportAction(type) {
    clearFeedback();
    setExportBusy(type);
    try {
      if (type === 'json') {
        await api.auth.exportBackup();
        setStatusMsg('Personal JSON journal archive downloaded.');
      } else if (type === 'trades_csv') {
        await api.reports.downloadTradesCsv();
        setStatusMsg('Trade execution CSV downloaded.');
      } else if (type === 'summary_csv') {
        await api.reports.downloadCsv();
        setStatusMsg('Portfolio summary CSV downloaded.');
      } else if (type === 'summary_pdf') {
        await api.reports.downloadPdf();
        setStatusMsg('PDF statement downloaded.');
      }
    } catch (err) {
      setError(err.message || 'Export failed.');
    } finally {
      setExportBusy('');
    }
  }

  async function handleConfirmedFactoryReset() {
    setDangerConfirm(null);
    await savePatch(
      {
        theme: 'LIGHT',
        timezone: 'UTC',
        reportingCurrency: 'USD',
        preferences: {
          colorTheme: 'slate',
          accentColor: 'theme',
          density: 'comfortable',
          fontSize: 'md',
          fontFamily: 'inter',
          borderRadius: 'balanced',
          highContrast: false,
          colorBlindMode: false,
          reducedMotion: false,
          sidebarCollapsedDefault: false,
          privacyMode: false,
          dateFormat: 'YYYY-MM-DD',
          timeFormat: '24h',
          weekStartsOn: 'MONDAY',
          numberFormat: 'EN_US',
          notifications: DEFAULT_NOTIFICATIONS_PREFS,
          ...DEFAULT_APP_PREFS,
        },
      },
      'Website appearance & configuration restored to factory defaults.'
    );
  }

  async function handleConfirmedDemoReset() {
    setDangerConfirm(null);
    clearFeedback();
    setResettingDemo(true);
    try {
      await resetDemo();
      await refreshAccounts();
      setWorkspaceStats(null);
      setStatusMsg('Demo workspace restored to clean starting state.');
    } catch (err) {
      setError(err.message || 'Could not reset demo data.');
    } finally {
      setResettingDemo(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    clearFeedback();
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setChangingPw(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg('Password updated. Active sessions rotated — signing out.');
      setTimeout(() => {
        logout();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Could not update password.');
    } finally {
      setChangingPw(false);
    }
  }

  useEffect(() => {
    function handleSaveShortcut(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && isDirty && !saving) {
        e.preventDefault();
        handleSaveActiveSection();
      }
    }
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  });

  const avatarInitial = String(displayName || user?.displayName || 'T').trim().charAt(0).toUpperCase();
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingItems = useMemo(() => {
    if (!normalizedQuery) return [];
    return SETTINGS_SEARCH_INDEX.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.keywords.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return SETTINGS_GROUPS;
    const hitTabs = new Set(matchingItems.map((m) => m.tab));
    return SETTINGS_GROUPS.map((grp) => ({
      ...grp,
      items: grp.items.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedQuery) ||
          item.desc.toLowerCase().includes(normalizedQuery) ||
          hitTabs.has(item.id)
      ),
    })).filter((grp) => grp.items.length > 0);
  }, [normalizedQuery, matchingItems]);

  const activeGroup =
    SETTINGS_GROUPS.find((g) => g.items.some((i) => i.id === activeTab))?.group || 'Account & Locale';
  const activeMeta = ALL_SETTINGS_ITEMS.find((i) => i.id === activeTab) || ALL_SETTINGS_ITEMS[0];

  const navCounts = {
    notifications: ['drawdownWarnings', 'propMilestones', 'journalReminders', 'accountActivity', 'appUpdates'].filter(
      (k) => Boolean(notifPrefs[k])
    ).length,
  };

  return (
    <div className="vset-root">
      {/* Persistent Left Settings Navigation Sidebar */}
      <aside className="vset-rail" aria-label="Settings navigation">
        <div className="vset-rail-profile">
          <div className="vset-rail-avatar" aria-hidden="true" style={{ overflow: 'hidden' }}>
            {avatarDataUrl ? (
              <img src={avatarDataUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              avatarInitial
            )}
          </div>
          <div className="vset-rail-meta">
            <strong>{displayName || user?.displayName || 'Trader'}</strong>
            <span>{isDemoUser ? 'Demo Workspace' : user?.email || 'Workspace'}</span>
          </div>
        </div>

        <div className="vset-search-wrap">
          <Search size={13} className="vset-search-icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            className="vset-search-input"
            placeholder="Filter settings…"
            aria-label="Filter settings"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchingItems.length > 0) {
                e.preventDefault();
                handleTabChange(matchingItems[0].tab, matchingItems[0].key);
              } else if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                setSearchQuery('');
              }
            }}
          />
          {searchQuery ? (
            <button
              type="button"
              className="vset-search-clear"
              aria-label="Clear filter"
              onClick={() => setSearchQuery('')}
            >
              <X size={12} />
            </button>
          ) : (
            <kbd className="vset-search-kbd">/</kbd>
          )}
        </div>

        <nav className="vset-nav" aria-label="Settings sections">
          {filteredGroups.map((group) => (
            <div key={group.group} className="vset-nav-group">
              <div className="vset-nav-group-title">{group.group}</div>
              {group.items.map((item) => {
                const active = activeTab === item.id;
                const badgeCount = navCounts[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`vset-nav-btn ${active ? 'active' : ''}`}
                    style={{ '--vset-tone': item.tone }}
                    onClick={() => handleTabChange(item.id)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="vset-nav-left">
                      <item.Icon size={15} aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {badgeCount ? <span className="vset-nav-count">{badgeCount}</span> : null}
                  </button>
                );
              })}
            </div>
          ))}

          {filteredGroups.length === 0 && (
            <p className="muted" style={{ fontSize: '0.78rem', padding: '6px 10px' }}>
              No matching settings.
            </p>
          )}
        </nav>

        {matchingItems.length > 0 && (
          <div className="vset-search-hits">
            <span className="label-kicker">Direct Matches</span>
            {matchingItems.slice(0, 4).map((hit) => (
              <button
                key={hit.label}
                type="button"
                className="vset-search-hit"
                onClick={() => handleTabChange(hit.tab, hit.key)}
              >
                <strong>{hit.label}</strong>
                <span className="muted">
                  {ALL_SETTINGS_ITEMS.find((i) => i.id === hit.tab)?.label}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="vset-rail-footer">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={12} />
            <span>{timezone.split('/').pop()?.replace(/_/g, ' ')}</span>
          </span>
          <span className="mono-num">{clockText}</span>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="vset-main-col">
        {/* Responsive Mobile Pill Bar */}
        <div className="vset-mobile-nav" aria-label="Mobile settings navigation">
          <div className="vset-search-wrap">
            <Search size={13} className="vset-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="vset-search-input"
              placeholder="Filter settings…"
              aria-label="Filter settings mobile"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="vset-mobile-pills" role="tablist">
            {ALL_SETTINGS_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`vset-mobile-pill ${active ? 'active' : ''}`}
                  style={{ '--vset-tone': item.tone }}
                  onClick={() => handleTabChange(item.id)}
                >
                  <item.Icon size={13} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <main className="vset-canvas">
          <div className="vset-canvas-inner">
            <header
              className="vset-masthead"
              style={{ '--vset-tone': activeMeta.tone || 'var(--accent-primary)' }}
            >
              <div>
                <div className="vset-eyebrow-row">
                  <span className="vset-eyebrow-dot" aria-hidden="true" />
                  <span className="fx-eyebrow" style={{ color: activeMeta.tone }}>
                    {activeGroup} · Website Settings
                  </span>
                </div>
                <h1 className="vset-title">{activeMeta.label}</h1>
                <p className="vset-subtitle">{activeMeta.desc}</p>
              </div>
              <div className="vset-masthead-meta">
                <span className="tag mono-num">{reportingCurrency}</span>
                <span className="tag mono-num">{timezone}</span>
                {isDirty && <span className="tag tag-info">Unsaved Edits</span>}
              </div>
            </header>

            {error && <div className="desk-alert error" role="alert">{error}</div>}
            {statusMsg && (
              <div
                className="desk-alert"
                role="status"
                style={{
                  borderColor: 'var(--signal-profit-border)',
                  background: 'var(--signal-profit-soft)',
                  color: 'var(--signal-profit-text)',
                }}
              >
                {statusMsg}
              </div>
            )}

            {activeTab === 'profile' && (
              <PersonalProfileSection
                user={user}
                isDemoUser={isDemoUser}
                avatarDataUrl={avatarDataUrl}
                setAvatarDataUrl={setAvatarDataUrl}
                firstName={firstName}
                setFirstName={setFirstName}
                lastName={lastName}
                setLastName={setLastName}
                displayName={displayName}
                setDisplayName={setDisplayName}
                bio={bio}
                setBio={setBio}
                country={country}
                setCountry={setCountry}
                location={location}
                setLocation={setLocation}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'security' && (
              <SecuritySessionsSection
                user={user}
                isDemoUser={isDemoUser}
                currentPassword={currentPassword}
                setCurrentPassword={setCurrentPassword}
                newPassword={newPassword}
                setNewPassword={setNewPassword}
                confirmPassword={confirmPassword}
                setConfirmPassword={setConfirmPassword}
                showCurrentPw={showCurrentPw}
                setShowCurrentPw={setShowCurrentPw}
                showNewPw={showNewPw}
                setShowNewPw={setShowNewPw}
                changingPw={changingPw}
                confirmLogoutAll={confirmLogoutAll}
                setConfirmLogoutAll={setConfirmLogoutAll}
                onChangePassword={handleChangePassword}
                onSetInitialPassword={setInitialPassword}
                onRequestEmailChange={requestEmailChange}
                onConfirmEmailChange={confirmEmailChange}
                onCancelEmailChange={cancelEmailChange}
                onUnlinkGoogle={unlinkGoogle}
                onDeleteAccount={deleteAccount}
                onLogout={logout}
                onLogoutAll={logoutAll}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'regional' && (
              <AccountRegionalSection
                reportingCurrency={reportingCurrency}
                setReportingCurrency={setReportingCurrency}
                timezone={timezone}
                setTimezone={setTimezone}
                dateFormat={dateFormat}
                setDateFormat={setDateFormat}
                timeFormat={timeFormat}
                setTimeFormat={setTimeFormat}
                weekStartsOn={weekStartsOn}
                setWeekStartsOn={setWeekStartsOn}
                numberFormat={numberFormat}
                setNumberFormat={setNumberFormat}
                clockText={clockText}
                onDetectTimezone={handleDetectTimezone}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'appearance' && (
              <AppearanceStudioSection
                theme={theme}
                setTheme={setTheme}
                colorTheme={colorTheme}
                setColorTheme={setColorTheme}
                accentColor={accentColor}
                setAccentColor={setAccentColor}
                density={density}
                setDensity={setDensity}
                fontSize={fontSize}
                setFontSize={setFontSize}
                fontFamily={fontFamily}
                setFontFamily={setFontFamily}
                borderRadius={borderRadius}
                setBorderRadius={setBorderRadius}
                sidebarCollapsedDefault={sidebarCollapsedDefault}
                setSidebarCollapsedDefault={setSidebarCollapsedDefault}
                reducedMotion={reducedMotion}
                setReducedMotion={setReducedMotion}
                highContrast={highContrast}
                setHighContrast={setHighContrast}
                colorBlindMode={colorBlindMode}
                setColorBlindMode={setColorBlindMode}
                privacyMode={privacyMode}
                isDirty={isDirty}
                onRevertPreview={() => {
                  clearFeedback();
                  resetDraftFromUser();
                }}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsSection
                notifPrefs={notifPrefs}
                setNotifPrefs={setNotifPrefs}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'preferences' && (
              <AppPreferencesSection
                appPrefs={appPrefs}
                setAppPrefs={setAppPrefs}
                sidebarCollapsedDefault={sidebarCollapsedDefault}
                setSidebarCollapsedDefault={setSidebarCollapsedDefault}
                onRequestRestoreDefaults={() => setDangerConfirm('FACTORY')}
                saving={saving}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'data' && (
              <DataVaultSection
                accountsCount={accounts.length}
                workspaceStats={workspaceStats}
                exportBusy={exportBusy}
                onExportAction={handleExportAction}
                privacyMode={privacyMode}
                onTogglePrivacyMode={handleTogglePrivacyMode}
                isDemoUser={isDemoUser}
                saving={saving}
                resettingDemo={resettingDemo}
                onRequestDangerConfirm={setDangerConfirm}
                highlightedKey={highlightedKey}
              />
            )}

            {activeTab === 'about' && (
              <HelpAboutSection highlightedKey={highlightedKey} />
            )}

            {/* Floating Unsaved Changes Action Bar */}
            {isDirty && (
              <div className="vset-save-dock" role="region" aria-label="Unsaved settings bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 500 }}>
                    Unsaved changes in <strong>{activeMeta.label}</strong>
                  </span>
                  <kbd className="vset-kbd-hint">Ctrl+S</kbd>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      clearFeedback();
                      resetDraftFromUser();
                    }}
                    disabled={saving}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleSaveActiveSection}
                    disabled={saving}
                  >
                    <Check size={14} />
                    <span>{saving ? 'Saving…' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Confirmation Modal for Resets */}
      {dangerConfirm && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm reset action"
          onClick={() => setDangerConfirm(null)}
        >
          <div
            className="panel panel-pad"
            style={{ maxWidth: 440, width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <AlertTriangle size={18} className="tone-neg" />
              <h2 style={{ fontSize: '1.05rem', margin: 0 }}>
                {dangerConfirm === 'FACTORY'
                  ? 'Restore Website Default Preferences?'
                  : 'Reset Demo Workspace Data?'}
              </h2>
            </div>
            <p className="muted" style={{ fontSize: '0.83rem', lineHeight: 1.55, marginBottom: 18 }}>
              {dangerConfirm === 'FACTORY'
                ? 'This restores theme, palette, timezone, notification filters, and UI defaults back to factory settings. Your accounts, trades, and strategies remain untouched.'
                : 'This clears custom edits in your demo session and re-seeds the default demo accounts and sample trades.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDangerConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={
                  dangerConfirm === 'FACTORY'
                    ? handleConfirmedFactoryReset
                    : handleConfirmedDemoReset
                }
              >
                {dangerConfirm === 'FACTORY' ? 'Restore Defaults' : 'Reset Demo Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
