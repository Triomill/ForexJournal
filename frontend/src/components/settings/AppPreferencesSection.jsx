import { Link } from 'react-router-dom';
import { Info, Keyboard, RotateCcw } from 'lucide-react';
import { LANDING_ROUTE_OPTIONS } from './settingsConstants.js';
import { SettingField, SettingToggle } from './SettingsPrimitives.jsx';

export default function AppPreferencesSection({
  appPrefs,
  setAppPrefs,
  sidebarCollapsedDefault,
  setSidebarCollapsedDefault,
  onRequestRestoreDefaults,
  saving,
  highlightedKey,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Startup & Navigation */}
      <section
        className={`vset-section ${highlightedKey === 'pref-nav' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="pref-nav"
      >
        <div className="vset-section-head">
          <div>
            <h3>Startup, Navigation &amp; Workspace Layout</h3>
            <p>Configure where the website opens after sign-in and how navigation behaves.</p>
          </div>
        </div>

        <div className="vset-list">
          <SettingField
            title="Default Landing Page"
            badge={{ text: 'Synced on Sign-In', tone: 'is-live' }}
            description="Workspace route opened automatically when you sign in."
            htmlFor="pref-landing"
          >
            <select
              id="pref-landing"
              className="select"
              value={appPrefs.defaultLandingRoute}
              onChange={(e) => setAppPrefs((p) => ({ ...p, defaultLandingRoute: e.target.value }))}
            >
              {LANDING_ROUTE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </SettingField>

          <SettingToggle
            id="pref-remember-route"
            title="Remember Last Visited Page"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Overrides default landing route by reopening your last active workspace path."
            checked={Boolean(appPrefs.rememberLastRoute)}
            onChange={(v) => setAppPrefs((p) => ({ ...p, rememberLastRoute: v }))}
          />

          <SettingToggle
            id="pref-sidebar-collapse"
            title="Compact Navigation Sidebar Default"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Starts every desktop session with the icon-only navigation rail."
            checked={Boolean(sidebarCollapsedDefault)}
            onChange={setSidebarCollapsedDefault}
          />

          <SettingToggle
            id="pref-shortcuts"
            title="Global Keyboard Shortcuts"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Enables quick keys like Cmd/Ctrl+K (Command Palette) and N (New Trade)."
            checked={appPrefs.enableShortcuts !== false}
            onChange={(v) => setAppPrefs((p) => ({ ...p, enableShortcuts: v }))}
          />
        </div>
      </section>

      {/* Tables, Calendars & Charts Display Preferences */}
      <section className="vset-section">
        <div className="vset-section-head">
          <div>
            <h3>Default Views, Charts &amp; Interaction</h3>
            <p>General website interface preferences across tables, calendars, and dialogs.</p>
          </div>
        </div>

        <div className="vset-list">
          <SettingField
            title="Default Dashboard Focus"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Preferred initial summary perspective saved in your profile."
            htmlFor="pref-dash-view"
          >
            <select
              id="pref-dash-view"
              className="select"
              value={appPrefs.defaultDashboardView}
              onChange={(e) => setAppPrefs((p) => ({ ...p, defaultDashboardView: e.target.value }))}
            >
              <option value="OVERVIEW">Executive Overview</option>
              <option value="EXECUTIONS">Recent Executions Focus</option>
              <option value="CALENDAR">Calendar Pulse</option>
            </select>
          </SettingField>

          <SettingField
            title="Default Calendar Display"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Preferred metric highlight when reviewing monthly trading calendars."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Default calendar display">
              {[
                { id: 'PNL', label: 'Net P&L' },
                { id: 'TRADES', label: 'Trade Count' },
                { id: 'RR', label: 'R-Multiple' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={appPrefs.defaultCalendarView === c.id}
                  className={`seg-btn ${appPrefs.defaultCalendarView === c.id ? 'active' : ''}`}
                  onClick={() => setAppPrefs((p) => ({ ...p, defaultCalendarView: c.id }))}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Default Chart &amp; Metric Unit"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Choose currency ($) or R-multiple display preference across analytics previews."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Default metric unit">
              {[
                { id: 'USD', label: '$ Currency' },
                { id: 'R', label: 'R-Multiples' },
              ].map((u) => (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={appPrefs.defaultMetricUnit === u.id}
                  className={`seg-btn ${appPrefs.defaultMetricUnit === u.id ? 'active' : ''}`}
                  onClick={() => setAppPrefs((p) => ({ ...p, defaultMetricUnit: u.id }))}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Default Ledger Layout"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Choose structured table rows or card layout preference."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Default ledger view">
              {[
                { id: 'TABLE', label: 'Table' },
                { id: 'CARDS', label: 'Cards' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={appPrefs.defaultTradeView === v.id}
                  className={`seg-btn ${appPrefs.defaultTradeView === v.id ? 'active' : ''}`}
                  onClick={() => setAppPrefs((p) => ({ ...p, defaultTradeView: v.id }))}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Default Pagination Size"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Rows per page requested across paginated execution views."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Default pagination size">
              {['25', '50', '100'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  role="radio"
                  aria-checked={String(appPrefs.defaultPaginationSize) === sz}
                  className={`seg-btn ${String(appPrefs.defaultPaginationSize) === sz ? 'active' : ''}`}
                  onClick={() => setAppPrefs((p) => ({ ...p, defaultPaginationSize: sz }))}
                >
                  {sz} rows
                </button>
              ))}
            </div>
          </SettingField>

          <SettingToggle
            id="pref-confirm-del"
            title="Confirmation Before Deleting Records"
            badge={{ text: 'Safety Guard', tone: 'is-live' }}
            description="Always require explicit confirmation dialogs before removing trades, accounts, or resets."
            checked={appPrefs.confirmBeforeDelete !== false}
            onChange={(v) => setAppPrefs((p) => ({ ...p, confirmBeforeDelete: v }))}
          />

          <SettingToggle
            id="pref-autosave"
            title="Preserve Local Draft Inputs"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Retains unsaved text inputs when switching tabs inside Settings."
            checked={appPrefs.autosaveDrafts !== false}
            onChange={(v) => setAppPrefs((p) => ({ ...p, autosaveDrafts: v }))}
          />
        </div>
      </section>

      {/* Keyboard Shortcuts Reference & Trading Settings Relocation Note */}
      <div className="vset-split-2">
        <section className="vset-panel">
          <div className="vset-panel-head">
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Keyboard size={15} />
              <span>Workspace Keyboard Shortcuts</span>
            </h3>
            <p>Fast navigation commands available across desktop views.</p>
          </div>
          <div className="vset-list" style={{ marginTop: 8 }}>
            {[
              { key: 'Ctrl / Cmd + K', action: 'Open global command palette' },
              { key: 'N', action: 'Open quick trade logger' },
              { key: '/', action: 'Focus Settings search box' },
              { key: 'Ctrl / Cmd + S', action: 'Save unsaved Settings changes' },
              { key: 'Esc', action: 'Close modal or clear focus' },
            ].map((item) => (
              <div key={item.key} className="vset-row" style={{ padding: '9px 4px' }}>
                <span className="muted" style={{ fontSize: '0.78rem' }}>{item.action}</span>
                <kbd className="vset-kbd-hint">{item.key}</kbd>
              </div>
            ))}
          </div>
        </section>

        <section className="vset-panel fx-zone-editorial" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: '0.92rem' }}>
              <Info size={15} style={{ color: 'var(--mod-capital)' }} />
              <span>Trading &amp; Risk Configuration Locations</span>
            </div>
            <p className="muted" style={{ fontSize: '0.78rem', lineHeight: 1.55, marginTop: 6 }}>
              To keep Website Settings focused, account-level risk limits, prop drawdown rulebooks, and strategy rules live directly on their dedicated modules:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10, fontSize: '0.79rem' }}>
              <Link to="/accounts">• Accounts → Per-Account Drawdown &amp; Daily Loss Limits</Link>
              <Link to="/prop-tracker">• Prop Firm Desk → Evaluation Phases &amp; Payout Rules</Link>
              <Link to="/strategies">• Strategies → Setup Playbooks &amp; Risk Rules</Link>
            </div>
          </div>

          <div style={{ paddingTop: 12, borderTop: '1px solid var(--border-hairline)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="muted" style={{ fontSize: '0.74rem' }}>Reset website settings only</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={saving}
              onClick={onRequestRestoreDefaults}
            >
              <RotateCcw size={13} />
              <span>Restore Defaults</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
