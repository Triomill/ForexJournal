/**
 * Reusable theme-adaptive glassmorphism Recharts tooltip component.
 * Automatically inherits Daylight Porcelain or Midnight Ledger tokens via CSS variables.
 */
export default function AnalyticsTooltip({
  active,
  payload,
  label,
  titleFormatter,
  subtitleFormatter,
  rowsFormatter,
  badgeFormatter,
}) {
  if (!active || !payload || payload.length === 0) return null;

  const firstItem = payload[0];
  const datum = firstItem?.payload || {};

  const title = titleFormatter
    ? titleFormatter(datum, label, payload)
    : datum.tooltipTitle || datum.label || datum.date || label || 'Metric';

  const subtitle = subtitleFormatter
    ? subtitleFormatter(datum, label, payload)
    : datum.tooltipSubtitle || '';

  const badge = badgeFormatter ? badgeFormatter(datum, payload) : datum.tooltipBadge || null;

  const rows = rowsFormatter
    ? rowsFormatter(datum, payload)
    : payload.map((entry, idx) => ({
        label: entry.name || entry.dataKey || `Series ${idx + 1}`,
        value: entry.value,
        color: entry.color || entry.fill || 'var(--accent-primary)',
      }));

  const dotAccent = datum.accentColor || firstItem?.color || firstItem?.fill || 'var(--accent-primary)';

  return (
    <div
      className="an-recharts-tooltip"
      style={{
        background: 'var(--chart-tooltip-bg)',
        border: '1px solid var(--chart-tooltip-border)',
        color: 'var(--text-primary)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        boxShadow: 'var(--chart-tooltip-shadow)',
      }}
    >
      <div className="an-glass-tip-head">
        <div className="an-glass-tip-title-group">
          <span
            className="an-glass-tip-dot"
            style={{
              background: dotAccent,
              boxShadow: `0 0 8px ${dotAccent}`,
            }}
          />
          <strong className="an-glass-tip-title">{title}</strong>
        </div>
        {badge && (
          <span className={`an-glass-tip-badge ${badge.tone || 'neutral'}`}>
            {badge.text}
          </span>
        )}
      </div>

      {subtitle && <div className="an-glass-tip-sub">{subtitle}</div>}

      <div className="an-glass-tip-rows">
        {rows.map((row, idx) => (
          <div key={row.label || idx} className="an-glass-tip-row">
            <span className="an-glass-tip-label">
              {row.dotColor && (
                <span
                  className="an-tip-inline-dot"
                  style={{ background: row.dotColor }}
                />
              )}
              {row.label}
            </span>
            <strong className={`an-glass-tip-val mono-num ${row.tone || ''}`}>
              {row.value}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}
