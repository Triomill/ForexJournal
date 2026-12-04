import { Download, FileJson, FileSpreadsheet, FileText, Info, RefreshCw, RotateCcw } from 'lucide-react';
import { SettingField, SettingToggle } from './SettingsPrimitives.jsx';

export default function DataVaultSection({
  accountsCount,
  workspaceStats,
  exportBusy,
  onExportAction,
  privacyMode,
  onTogglePrivacyMode,
  isDemoUser,
  saving,
  resettingDemo,
  onRequestDangerConfirm,
  highlightedKey,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
      {/* 5-Column Module-Accented Record Inventory Strip */}
      <div className="vset-vault-strip" aria-label="Workspace record inventory">
        <div className="vset-vault-cell" style={{ '--vset-vault-tone': 'var(--mod-capital)' }}>
          <span className="label-kicker">Accounts</span>
          <strong>{workspaceStats?.accounts ?? accountsCount}</strong>
        </div>
        <div className="vset-vault-cell" style={{ '--vset-vault-tone': 'var(--accent-primary)' }}>
          <span className="label-kicker">Trades</span>
          <strong>{workspaceStats?.trades ?? '—'}</strong>
        </div>
        <div className="vset-vault-cell" style={{ '--vset-vault-tone': 'var(--mod-strategy)' }}>
          <span className="label-kicker">Strategies</span>
          <strong>{workspaceStats?.strategies ?? '—'}</strong>
        </div>
        <div className="vset-vault-cell" style={{ '--vset-vault-tone': 'var(--mod-lab)' }}>
          <span className="label-kicker">Backtests</span>
          <strong>{workspaceStats?.backtests ?? '—'}</strong>
        </div>
        <div className="vset-vault-cell" style={{ '--vset-vault-tone': 'var(--mod-vault)' }}>
          <span className="label-kicker">Milestones</span>
          <strong>{workspaceStats?.achievements ?? '—'}</strong>
        </div>
      </div>

      {/* Privacy & Storage Preferences */}
      <section className="vset-section">
        <div className="vset-section-head">
          <div>
            <h3>Privacy &amp; Data Retention</h3>
            <p>Control balance visibility and review how your workspace data is persisted.</p>
          </div>
        </div>
        <div className="vset-list">
          <SettingToggle
            id="data-privacy-mask"
            title="Privacy / Screenshot Mask Mode"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Masks currency amounts across Dashboard, Trade Ledger, Personal Capital, and Topbar while preserving percentages and R-multiples."
            checked={Boolean(privacyMode)}
            onChange={onTogglePrivacyMode}
          />
          <SettingField
            title="Storage &amp; Session Retention"
            badge={{ text: 'Account Scoped', tone: 'is-note' }}
            description="All trading accounts, trades, journals, backtests, and preferences are isolated strictly to your user profile. Sessions expire automatically on sign-out."
            inline
          >
            <span className="tag tag-profit">Private Workspace</span>
          </SettingField>
        </div>
      </section>

      {/* 2x2 Export Vault */}
      <section
        className={`vset-section ${highlightedKey === 'data-export' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="data-export"
      >
        <div className="vset-section-head">
          <div>
            <h3>Portable Exports &amp; Personal Archive</h3>
            <p>Download complete JSON backups, CSV spreadsheets, or PDF performance statements anytime.</p>
          </div>
        </div>

        <div className="vset-export-grid">
          <article className="vset-export-card">
            <div>
              <div className="vset-export-top">
                <span className="inline-flex-icon" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  <FileJson size={16} style={{ color: 'var(--accent-primary)' }} />
                  <span>Full Journal &amp; Profile JSON</span>
                </span>
                <span className="tag tag-info mono-num">JSON</span>
              </div>
              <p className="muted" style={{ fontSize: '0.76rem', lineHeight: 1.48 }}>
                Complete personal data export covering your profile, preferences, accounts, trades, journals, backtests, and milestones.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={Boolean(exportBusy)}
              onClick={() => onExportAction('json')}
            >
              <Download size={13} />
              <span>{exportBusy === 'json' ? 'Exporting…' : 'Download Personal Data'}</span>
            </button>
          </article>

          <article className="vset-export-card">
            <div>
              <div className="vset-export-top">
                <span className="inline-flex-icon" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  <FileSpreadsheet size={16} style={{ color: 'var(--signal-profit)' }} />
                  <span>Trade Execution Ledger CSV</span>
                </span>
                <span className="tag tag-profit mono-num">CSV</span>
              </div>
              <p className="muted" style={{ fontSize: '0.76rem', lineHeight: 1.48 }}>
                Formula-injection-safe CSV export of all logged executions for external analysis or tax records.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={Boolean(exportBusy)}
              onClick={() => onExportAction('trades_csv')}
            >
              <Download size={13} />
              <span>{exportBusy === 'trades_csv' ? 'Exporting…' : 'Export Trades CSV'}</span>
            </button>
          </article>

          <article className="vset-export-card">
            <div>
              <div className="vset-export-top">
                <span className="inline-flex-icon" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  <FileSpreadsheet size={16} style={{ color: 'var(--mod-lab)' }} />
                  <span>Portfolio Summary CSV</span>
                </span>
                <span className="tag mono-num">CSV</span>
              </div>
              <p className="muted" style={{ fontSize: '0.76rem', lineHeight: 1.48 }}>
                Aggregated account metrics, win rate, profit factor, and net realized summary sheet.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={Boolean(exportBusy)}
              onClick={() => onExportAction('summary_csv')}
            >
              <Download size={13} />
              <span>{exportBusy === 'summary_csv' ? 'Exporting…' : 'Summary CSV'}</span>
            </button>
          </article>

          <article className="vset-export-card">
            <div>
              <div className="vset-export-top">
                <span className="inline-flex-icon" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  <FileText size={16} style={{ color: 'var(--mod-prop)' }} />
                  <span>PDF Performance Statement</span>
                </span>
                <span className="tag tag-caution mono-num">PDF</span>
              </div>
              <p className="muted" style={{ fontSize: '0.76rem', lineHeight: 1.48 }}>
                Formatted PDF portfolio statement generated directly from your recorded trades.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={Boolean(exportBusy)}
              onClick={() => onExportAction('summary_pdf')}
            >
              <Download size={13} />
              <span>{exportBusy === 'summary_pdf' ? 'Exporting…' : 'Export PDF Report'}</span>
            </button>
          </article>
        </div>
      </section>

      <div className="desk-alert info">
        <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
        <span style={{ fontSize: '0.75rem' }}>
          To permanently delete your account or sign out of all active devices, open Account &amp; Security.
        </span>
      </div>

      {/* Isolated Danger Zone */}
      <section className="vset-danger-box">
        <div className="vset-section-head">
          <div>
            <h3 style={{ color: 'var(--signal-loss-text)' }}>Workspace Resets</h3>
            <p>Confirmation is required before resetting website preferences or sandbox data.</p>
          </div>
        </div>
        <div className="vset-list" style={{ borderTopColor: 'var(--signal-loss-border)' }}>
          <SettingField
            title="Restore Factory Website Preferences"
            description="Resets theme, palette, timezone, notification filters, and UI preferences back to defaults. Accounts and trades remain intact."
            inline
          >
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={saving}
              onClick={() => onRequestDangerConfirm('FACTORY')}
            >
              <RotateCcw size={13} />
              <span>Restore Defaults</span>
            </button>
          </SettingField>

          {isDemoUser && (
            <SettingField
              title="Reset Demo Workspace Data"
              description="Clears custom edits in this sandbox and re-seeds the default demo accounts and sample trades."
              inline
            >
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={resettingDemo}
                onClick={() => onRequestDangerConfirm('DEMO')}
              >
                <RefreshCw size={13} />
                <span>{resettingDemo ? 'Resetting…' : 'Reset Demo Data'}</span>
              </button>
            </SettingField>
          )}
        </div>
      </section>
    </div>
  );
}
