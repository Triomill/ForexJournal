import { useMemo, useState } from 'react';
import { Globe, Info, Search, Sparkles } from 'lucide-react';
import {
  CURATED_TIMEZONES,
  CURRENCIES,
  NUMBER_FORMAT_OPTIONS,
  formatDateSample,
  formatNumberSample,
  getTimezoneUtcOffset,
} from './settingsConstants.js';
import { SettingField } from './SettingsPrimitives.jsx';

function getUtcDayProgressPercent() {
  const now = new Date();
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes();
  return Math.max(1, Math.min(99, Math.round((mins / 1440) * 100)));
}

function getCurrentUtcWindowName() {
  const h = new Date().getUTCHours();
  if (h < 7) return 'Asian Consolidation';
  if (h < 12) return 'London Killzone';
  if (h < 16) return 'London / NY Overlap';
  if (h < 21) return 'New York PM Session';
  return 'Late Rollover / Pacific';
}

export default function AccountRegionalSection({
  reportingCurrency,
  setReportingCurrency,
  timezone,
  setTimezone,
  dateFormat,
  setDateFormat,
  timeFormat,
  setTimeFormat,
  weekStartsOn,
  setWeekStartsOn,
  numberFormat,
  setNumberFormat,
  clockText,
  onDetectTimezone,
  highlightedKey,
}) {
  const [tzQuery, setTzQuery] = useState('');
  const utcOffset = getTimezoneUtcOffset(timezone);
  const utcProgress = getUtcDayProgressPercent();
  const activeUtcWindow = getCurrentUtcWindowName();

  const allTimezones = useMemo(() => {
    const map = new Map(CURATED_TIMEZONES.map((z) => [z.value, z.label]));
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
        for (const zone of Intl.supportedValuesOf('timeZone')) {
          if (!map.has(zone)) {
            map.set(zone, zone.replace(/_/g, ' '));
          }
        }
      }
    } catch {
      // Fallback to curated list cleanly
    }
    if (timezone && !map.has(timezone)) {
      map.set(timezone, `${timezone} (Current)`);
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [timezone]);

  const filteredTimezones = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    if (!q) return allTimezones;
    return allTimezones.filter(
      (tz) => tz.value.toLowerCase().includes(q) || tz.label.toLowerCase().includes(q)
    );
  }, [allTimezones, tzQuery]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Top Split: Live DST Clock Visualizer + Timestamp Safety Guarantee */}
      <div
        className={`vset-split-2 ${highlightedKey === 'reg-timezone' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="reg-timezone"
      >
        <section className="vset-panel">
          <div className="vset-panel-head">
            <h3>Timezone Selection</h3>
            <p>Search any IANA timezone or auto-detect from your browser with DST handling.</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={13} className="vset-search-icon" />
                <input
                  type="search"
                  className="input"
                  style={{ paddingLeft: 30 }}
                  placeholder="Search timezone (e.g. Tokyo, London, Chicago)…"
                  aria-label="Search timezone"
                  value={tzQuery}
                  onChange={(e) => setTzQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onDetectTimezone}
              >
                <Sparkles size={12} />
                <span>Auto-Detect</span>
              </button>
            </div>

            <select
              id="reg-tz"
              aria-label="Select timezone"
              className="select"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {filteredTimezones.length === 0 ? (
                <option value={timezone}>{timezone} (No search matches)</option>
              ) : (
                filteredTimezones.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))
              )}
            </select>

            <div className="desk-alert info" style={{ marginTop: 4 }}>
              <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: '0.75rem' }}>
                Changing your display timezone only formats UI clocks and summaries — stored trade execution timestamps remain untouched.
              </span>
            </div>
          </div>
        </section>

        <aside className="vset-clock-panel fx-dot-matrix">
          <div className="vset-clock-head">
            <span className="vset-inline-eyebrow">
              <Globe size={13} />
              <span>Local Time Preview</span>
            </span>
            <span className="tag tag-info mono-num">{utcOffset}</span>
          </div>
          <div className="vset-clock-readout mono-num">{clockText}</div>
          <div className="muted" style={{ fontSize: '0.76rem' }}>
            {timezone} · DST handled automatically by IANA zone rules
          </div>

          <div className="vset-killzone-strip" aria-label="24-hour global trading session timeline">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
              <span className="muted">UTC Market Window</span>
              <strong style={{ color: 'var(--mod-lab)' }}>{activeUtcWindow}</strong>
            </div>
            <div className="vset-killzone-bar">
              <span className="vset-kz-seg asia" title="Asian Session (00:00–08:00 UTC)" />
              <span className="vset-kz-seg london" title="London Killzone (08:00–13:00 UTC)" />
              <span className="vset-kz-seg overlap" title="London/NY Overlap (13:00–17:00 UTC)" />
              <span className="vset-kz-seg ny" title="NY PM / Rollover (17:00–24:00 UTC)" />
              <span className="vset-kz-cursor" style={{ left: `${utcProgress}%` }} aria-hidden="true" />
            </div>
            <div className="vset-kz-labels mono-num">
              <span>Asia</span>
              <span>London</span>
              <span>Overlap</span>
              <span>NY Close</span>
            </div>
          </div>

          <div className="vset-clock-meta-grid">
            <div>
              <span className="label-kicker">Date Sample</span>
              <strong className="mono-num">{formatDateSample(dateFormat)}</strong>
            </div>
            <div>
              <span className="label-kicker">Number Sample</span>
              <strong className="mono-num">+{formatNumberSample(numberFormat)}</strong>
            </div>
          </div>
        </aside>
      </div>

      {/* Regional & Formatting Controls */}
      <section
        className={`vset-section ${highlightedKey === 'reg-formats' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="reg-formats"
      >
        <div className="vset-section-head">
          <div>
            <h3>Formatting, Separators &amp; Display Currency</h3>
            <p>Account P&amp;L always stays separated by native account currency.</p>
          </div>
        </div>

        <div className="vset-list">
          <SettingField
            title="Preferred Display Currency"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Default currency label for aggregated summaries, backtests, and overview views."
            htmlFor="reg-currency"
          >
            <select
              id="reg-currency"
              className="select"
              value={reportingCurrency}
              onChange={(e) => setReportingCurrency(e.target.value)}
            >
              {CURRENCIES.map((curr) => (
                <option key={curr} value={curr}>{curr}</option>
              ))}
            </select>
          </SettingField>

          <SettingField
            title="Date Format"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Preferred date order across workspace displays (CSV/JSON exports remain ISO 8601)."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Date format">
              {[
                { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={dateFormat === opt.value}
                  className={`seg-btn ${dateFormat === opt.value ? 'active' : ''}`}
                  onClick={() => setDateFormat(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Time Format"
            badge={{ text: 'Live clock', tone: 'is-live' }}
            description="Choose 12-hour (AM/PM) or 24-hour clock display."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Time format">
              {[
                { value: '12h', label: '12-Hour' },
                { value: '24h', label: '24-Hour' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={timeFormat === opt.value}
                  className={`seg-btn ${timeFormat === opt.value ? 'active' : ''}`}
                  onClick={() => setTimeFormat(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="First Day of Week"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Preferred week start anchor for weekly summaries (Sunday or Monday)."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="First day of week">
              {[
                { value: 'SUNDAY', label: 'Sunday' },
                { value: 'MONDAY', label: 'Monday' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={weekStartsOn === opt.value}
                  className={`seg-btn ${weekStartsOn === opt.value ? 'active' : ''}`}
                  onClick={() => setWeekStartsOn(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Number &amp; Separator Format"
            badge={{ text: 'Saved profile', tone: 'is-note' }}
            description="Choose decimal and thousands separator convention saved to your profile."
            htmlFor="reg-num-fmt"
          >
            <select
              id="reg-num-fmt"
              className="select"
              value={numberFormat}
              onChange={(e) => setNumberFormat(e.target.value)}
            >
              {NUMBER_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </SettingField>
        </div>
      </section>
    </div>
  );
}
