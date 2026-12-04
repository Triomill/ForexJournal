import { Link } from 'react-router-dom';
import { Bell, Info } from 'lucide-react';
import { SettingField, SettingToggle } from './SettingsPrimitives.jsx';

export default function NotificationsSection({ notifPrefs, setNotifPrefs, highlightedKey }) {
  const categoryKeys = [
    'drawdownWarnings',
    'propMilestones',
    'journalReminders',
    'accountActivity',
    'appUpdates',
  ];
  const enabledCount = categoryKeys.filter((k) => Boolean(notifPrefs[k])).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="vset-preset-bar fx-zone-editorial">
        <div style={{ minWidth: 220, flex: 1 }}>
          <span className="fx-eyebrow" style={{ color: 'var(--mod-journal)' }}>
            In-App Alert Center
          </span>
          <p className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
            {enabledCount} of {categoryKeys.length} notification categories enabled. View unread workspace alerts and mark all read in Notifications.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Link to="/notifications" className="btn btn-primary btn-sm">
            <Bell size={13} />
            <span>Open Notifications Center</span>
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              setNotifPrefs((p) => ({
                ...p,
                drawdownWarnings: true,
                propMilestones: true,
                journalReminders: true,
                accountActivity: true,
                appUpdates: true,
              }))
            }
          >
            All Active
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              setNotifPrefs((p) => ({
                ...p,
                drawdownWarnings: true,
                propMilestones: false,
                journalReminders: false,
                accountActivity: true,
                appUpdates: false,
              }))
            }
          >
            Security &amp; Alerts Only
          </button>
        </div>
      </div>

      <div className="desk-alert info">
        <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
        <span style={{ fontSize: '0.76rem' }}>
          Notifications run locally inside the workspace Alert Center. External email SMTP and browser push servers are not active on this server.
        </span>
      </div>

      <section
        className={`vset-section ${highlightedKey === 'notif-channels' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="notif-channels"
      >
        <div className="vset-section-head">
          <div>
            <h3>In-App Notification Categories</h3>
            <p>Choose which workspace events surface inside your topbar alert menu and feed.</p>
          </div>
          <span className="tag mono-num">{enabledCount} / {categoryKeys.length} active</span>
        </div>

        <div className="vset-list">
          <SettingToggle
            id="notif-activity"
            title="Account &amp; Security Notices"
            badge={{ text: 'In-App', tone: 'is-live' }}
            metaChip="Security"
            description="Alerts for suspended/breached book status updates and workspace session notices."
            checked={Boolean(notifPrefs.accountActivity)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, accountActivity: v }))}
          />
          <SettingToggle
            id="notif-dd"
            title="Risk Threshold Warnings"
            badge={{ text: 'In-App', tone: 'is-live' }}
            metaChip="Alert Feed"
            description="Surfaces notifications when configured account limits enter Caution or Danger zones."
            checked={Boolean(notifPrefs.drawdownWarnings)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, drawdownWarnings: v }))}
          />
          <SettingToggle
            id="notif-prop"
            title="Funded &amp; Evaluation Milestones"
            badge={{ text: 'In-App', tone: 'is-live' }}
            metaChip="Milestone"
            description="Flags funded milestones and consistency notifications inside the Alert Center."
            checked={Boolean(notifPrefs.propMilestones)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, propMilestones: v }))}
          />
          <SettingToggle
            id="notif-journal"
            title="Journal &amp; Review Reminders"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            metaChip="Reminder"
            description="Tracks your preference for post-session reflection prompts."
            checked={Boolean(notifPrefs.journalReminders)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, journalReminders: v }))}
          />
          <SettingToggle
            id="notif-updates"
            title="Application Updates &amp; Changelog"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            metaChip="Platform"
            description="Notes workspace feature additions inside Settings → Help & About."
            checked={Boolean(notifPrefs.appUpdates)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, appUpdates: v }))}
          />
        </div>
      </section>

      <section className="vset-section">
        <div className="vset-section-head">
          <div>
            <h3>Quiet Hours &amp; Digest Cadence</h3>
            <p>Control alert banner frequency and quiet periods.</p>
          </div>
        </div>
        <div className="vset-list">
          <SettingToggle
            id="notif-quiet"
            title="Enable Quiet Hours"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Mutes non-critical reminder badges during your off-desk window."
            checked={Boolean(notifPrefs.quietHoursEnabled)}
            onChange={(v) => setNotifPrefs((p) => ({ ...p, quietHoursEnabled: v }))}
          />

          {notifPrefs.quietHoursEnabled && (
            <SettingField
              title="Quiet Hours Window"
              badge={{ text: 'Local Time', tone: 'is-note' }}
              description="Start and end times for quiet window."
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="time"
                  aria-label="Quiet hours start"
                  className="input mono-num"
                  value={notifPrefs.quietHoursStart || '22:00'}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, quietHoursStart: e.target.value }))}
                />
                <input
                  type="time"
                  aria-label="Quiet hours end"
                  className="input mono-num"
                  value={notifPrefs.quietHoursEnd || '07:00'}
                  onChange={(e) => setNotifPrefs((p) => ({ ...p, quietHoursEnd: e.target.value }))}
                />
              </div>
            </SettingField>
          )}

          <SettingField
            title="Alert Grouping Cadence"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Preferred notification badge refresh cadence."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Notification frequency">
              {[
                { id: 'REALTIME', label: 'Real-Time' },
                { id: 'HOURLY', label: 'Hourly' },
                { id: 'DAILY', label: 'Daily Recap' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={(notifPrefs.frequency || 'REALTIME') === f.id}
                  className={`seg-btn ${(notifPrefs.frequency || 'REALTIME') === f.id ? 'active' : ''}`}
                  onClick={() => setNotifPrefs((p) => ({ ...p, frequency: f.id }))}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </SettingField>
        </div>
      </section>
    </div>
  );
}
