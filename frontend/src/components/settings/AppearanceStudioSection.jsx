import { Check, Eye, EyeOff, Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { MeridianEmblem } from '../illustrations/DeskIllustrations.jsx';
import {
  ACCENT_OPTIONS,
  FONT_FAMILY_OPTIONS,
  TEN_THEMES,
} from './settingsConstants.js';
import { SettingField, SettingToggle } from './SettingsPrimitives.jsx';

export default function AppearanceStudioSection({
  theme,
  setTheme,
  colorTheme,
  setColorTheme,
  accentColor,
  setAccentColor,
  density,
  setDensity,
  fontSize,
  setFontSize,
  fontFamily,
  setFontFamily,
  borderRadius,
  setBorderRadius,
  sidebarCollapsedDefault,
  setSidebarCollapsedDefault,
  reducedMotion,
  setReducedMotion,
  highContrast,
  setHighContrast,
  colorBlindMode,
  setColorBlindMode,
  privacyMode,
  isDirty,
  onRevertPreview,
  highlightedKey,
}) {
  const activeThemeMeta = TEN_THEMES.find((t) => t.id === colorTheme) || TEN_THEMES[9];
  const systemDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isSimDark = theme === 'DARK' || (theme === 'SYSTEM' && systemDark);
  const simPalette = isSimDark ? activeThemeMeta.dark : activeThemeMeta.light;
  const resolvedAccent =
    accentColor === 'theme'
      ? simPalette.accent
      : ACCENT_OPTIONS.find((a) => a.id === accentColor)?.swatch || simPalette.accent;

  const profitPreviewColor = colorBlindMode ? '#0072b2' : isSimDark ? '#38d399' : '#0d8a5f';
  const lossPreviewColor = colorBlindMode ? '#d55e00' : isSimDark ? '#fb7185' : '#d1344b';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Live Interactive Theme Simulator */}
      <section className="vset-simulator-wrap">
        <div className="vset-simulator-meta">
          <div>
            <span className="fx-eyebrow" style={{ color: 'var(--mod-strategy)' }}>
              Live Global Preview
            </span>
            <h3 style={{ fontSize: '0.96rem', marginTop: 2 }}>
              {activeThemeMeta.name} · {theme === 'LIGHT' ? 'Light Variant' : theme === 'DARK' ? 'Dark Variant' : 'System Auto'}
            </h3>
            <p className="muted" style={{ fontSize: '0.77rem', marginTop: 2 }}>
              Selections preview live across the entire application immediately. Click Save Changes below to persist.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="tag">{density}</span>
            <span className="tag">{borderRadius}</span>
            {colorBlindMode && <span className="tag tag-info">Color-Blind Safe</span>}
            {highContrast && <span className="tag">High Contrast</span>}
            {isDirty && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onRevertPreview}>
                <RotateCcw size={12} />
                <span>Revert</span>
              </button>
            )}
          </div>
        </div>

        <div
          className="vset-sim-window"
          style={{
            background: simPalette.canvas,
            color: simPalette.ink,
            borderColor: highContrast ? simPalette.ink : undefined,
            borderRadius: borderRadius === 'sharp' ? 6 : borderRadius === 'rounded' ? 18 : 12,
          }}
          aria-hidden="true"
        >
          <div
            className={`vset-sim-rail ${sidebarCollapsedDefault ? 'is-narrow' : ''}`}
            style={{ background: simPalette.rail }}
          >
            <div style={{ display: 'grid', placeItems: 'center', marginBottom: 6 }}>
              <MeridianEmblem size={18} />
            </div>
            <span className="vset-sim-nav is-active" style={{ background: resolvedAccent }} />
            <span className="vset-sim-nav" />
            <span className="vset-sim-nav" />
            <span className="vset-sim-nav" />
          </div>

          <div className="vset-sim-stage">
            <div className="vset-sim-topbar" style={{ background: simPalette.surface }}>
              <span>{activeThemeMeta.name} Workspace</span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span
                  className="vset-sim-pill"
                  style={{
                    background: `${resolvedAccent}22`,
                    color: resolvedAccent,
                  }}
                >
                  {privacyMode ? <EyeOff size={10} /> : <Eye size={10} />}
                  <span>{privacyMode ? 'Masked' : 'Visible'}</span>
                </span>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    background: resolvedAccent,
                    color: '#ffffff',
                    fontSize: '0.62rem',
                    fontWeight: 600,
                  }}
                >
                  Primary CTA
                </span>
              </div>
            </div>

            <div className="vset-sim-body">
              <div
                style={{
                  background: simPalette.surface,
                  padding: density === 'compact' ? '8px 10px' : '11px 13px',
                  borderRadius: borderRadius === 'sharp' ? 4 : borderRadius === 'rounded' ? 14 : 9,
                  border: `1px solid ${highContrast ? simPalette.ink : 'rgba(128,138,158,0.22)'}`,
                }}
              >
                <span className="vset-sim-kicker">COORDINATED SURFACE · {fontFamily.toUpperCase()}</span>
                <strong className="vset-sim-pnl" style={{ color: profitPreviewColor }}>
                  {privacyMode ? '••••••' : '+$8,325.00'}
                </strong>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: 4, background: `${profitPreviewColor}22`, color: profitPreviewColor }}>
                    PROFIT +2.4R
                  </span>
                  <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: 4, background: `${lossPreviewColor}22`, color: lossPreviewColor }}>
                    RISK -0.8R
                  </span>
                </div>
              </div>

              <div className="vset-sim-stats">
                <div style={{ background: simPalette.surface }}>
                  <span>Profit Factor</span>
                  <strong>5.68</strong>
                </div>
                <div style={{ background: simPalette.surface }}>
                  <span>Win Rate</span>
                  <strong>66.7%</strong>
                </div>
                <div style={{ background: simPalette.surface }}>
                  <span>Buttons &amp; Inputs</span>
                  <strong style={{ color: resolvedAccent }}>Synced</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Appearance Mode + 10 Coordinated Themes */}
      <section
        className={`vset-section ${highlightedKey === 'app-themes' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="app-themes"
      >
        <div className="vset-section-head">
          <div>
            <h3>Appearance Mode &amp; Curated Themes (10 Systems)</h3>
            <p>Each theme calibrates Light and Dark variants across canvas, sidebar, surfaces, borders, buttons, inputs, and states.</p>
          </div>

          <div className="seg-control" role="radiogroup" aria-label="Appearance mode">
            {[
              { id: 'LIGHT', label: 'Light', Icon: Sun },
              { id: 'DARK', label: 'Dark', Icon: Moon },
              { id: 'SYSTEM', label: 'System', Icon: Monitor },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={theme === m.id}
                className={`seg-btn ${theme === m.id ? 'active' : ''}`}
                onClick={() => setTheme(m.id)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <m.Icon size={12} />
                  <span>{m.label}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="vset-10theme-grid" role="radiogroup" aria-label="Coordinated color themes">
          {TEN_THEMES.map((item) => {
            const active = colorTheme === item.id;
            const variant = isSimDark ? item.dark : item.light;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`vset-palette-card ${active ? 'active' : ''}`}
                onClick={() => setColorTheme(item.id)}
              >
                <div className="vset-palette-preview" style={{ background: variant.canvas }}>
                  <div className="vset-palette-rail" style={{ background: variant.rail }}>
                    <span style={{ background: variant.accent }} />
                    <span style={{ background: variant.ink, opacity: 0.25 }} />
                  </div>
                  <div className="vset-palette-stage">
                    <div className="vset-palette-box" style={{ background: variant.surface }} />
                    <div className="vset-palette-dots">
                      <span style={{ background: item.light.accent }} title="Light accent" />
                      <span style={{ background: item.dark.accent }} title="Dark accent" />
                    </div>
                  </div>
                </div>

                <div className="vset-palette-meta">
                  <strong>{item.name}</strong>
                  <span className="muted">{item.subtitle}</span>
                </div>

                {active && (
                  <span className="vset-theme-check" aria-hidden="true">
                    <Check size={11} strokeWidth={2.75} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Accent Color Swatches */}
      <section className="vset-panel">
        <div className="vset-panel-head">
          <h3>Accent Color Override</h3>
          <p>Use each theme&rsquo;s native signature accent or override primary buttons, links, and active rails globally.</p>
        </div>

        <div className="vset-accent-row" role="radiogroup" aria-label="Accent color">
          {ACCENT_OPTIONS.map((opt) => {
            const active = accentColor === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`vset-accent-chip ${active ? 'active' : ''}`}
                onClick={() => setAccentColor(opt.id)}
              >
                <span className="vset-accent-dot" style={{ background: opt.swatch }} aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Typography, Layout Density, Radius & Accessibility */}
      <section
        className={`vset-section ${highlightedKey === 'app-a11y' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="app-a11y"
      >
        <div className="vset-section-head">
          <div>
            <h3>Typography, Density, Geometry &amp; Accessibility</h3>
            <p>Applied globally across tables, panels, buttons, navigation chrome, and status indicators.</p>
          </div>
        </div>

        <div className="vset-list">
          <SettingField
            title="Interface Density"
            badge={{ text: 'Global UI', tone: 'is-live' }}
            description="Controls padding inside tables, panels, and settings rows."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Interface density">
              {[
                { id: 'compact', label: 'Compact' },
                { id: 'comfortable', label: 'Comfortable' },
                { id: 'spacious', label: 'Spacious' },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={density === d.id}
                  className={`seg-btn ${density === d.id ? 'active' : ''}`}
                  onClick={() => setDensity(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Base Font Size"
            badge={{ text: 'Global UI', tone: 'is-live' }}
            description="Scales text readability across the entire application."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Font size">
              {[
                { id: 'sm', label: 'Small' },
                { id: 'md', label: 'Default' },
                { id: 'lg', label: 'Large' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={fontSize === s.id}
                  className={`seg-btn ${fontSize === s.id ? 'active' : ''}`}
                  onClick={() => setFontSize(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingField
            title="Curated Font Family"
            badge={{ text: 'Global UI', tone: 'is-live' }}
            description="Primary interface typeface for labels, menus, and workspace headings."
            htmlFor="app-font-select"
          >
            <select
              id="app-font-select"
              className="select"
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
            >
              {FONT_FAMILY_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
          </SettingField>

          <SettingField
            title="Corner Border Radius"
            badge={{ text: 'Global UI', tone: 'is-live' }}
            description="Adjusts crispness vs softness across cards, inputs, and buttons."
            inline
          >
            <div className="seg-control" role="radiogroup" aria-label="Border radius">
              {[
                { id: 'sharp', label: 'Sharp' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'rounded', label: 'Rounded' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={borderRadius === r.id}
                  className={`seg-btn ${borderRadius === r.id ? 'active' : ''}`}
                  onClick={() => setBorderRadius(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </SettingField>

          <SettingToggle
            id="cfg-sidebar"
            title="Collapse Navigation Sidebar by Default"
            badge={{ text: 'Synced live', tone: 'is-live' }}
            description="Starts workspace sessions with the compact icon sidebar rail for wider canvas area."
            checked={sidebarCollapsedDefault}
            onChange={setSidebarCollapsedDefault}
          />

          <SettingToggle
            id="cfg-motion"
            title="Reduced Animations"
            badge={{ text: 'Accessibility', tone: 'is-live' }}
            description="Disables route transitions and minimizes interface motion."
            checked={reducedMotion}
            onChange={setReducedMotion}
          />

          <SettingToggle
            id="cfg-contrast"
            title="High Contrast Mode"
            badge={{ text: 'Accessibility', tone: 'is-live' }}
            description="Strengthens border hairlines and secondary ink legibility in both Light and Dark themes."
            checked={highContrast}
            onChange={setHighContrast}
          />

          <SettingToggle
            id="cfg-colorblind"
            title="Color-Blind-Friendly Status Colors"
            badge={{ text: 'Okabe-Ito Safe', tone: 'is-live' }}
            description="Switches Profit/Loss status indicators to accessible Blue &amp; Vermilion hues globally."
            checked={colorBlindMode}
            onChange={setColorBlindMode}
          />
        </div>
      </section>
    </div>
  );
}
