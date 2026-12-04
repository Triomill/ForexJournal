export function SettingField({
  rowKey,
  highlightedKey,
  title,
  badge,
  description,
  htmlFor,
  inline = false,
  stacked = false,
  children,
}) {
  const isHighlighted = Boolean(rowKey && highlightedKey === rowKey);
  return (
    <div
      className={`vset-row ${stacked ? 'is-stacked' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
      data-setting-row={rowKey || undefined}
    >
      <div className="vset-row-info">
        <div className="vset-row-title-line">
          {htmlFor ? (
            <label htmlFor={htmlFor} className="vset-row-title">
              {title}
            </label>
          ) : (
            <span className="vset-row-title">{title}</span>
          )}
          {badge && <span className={`vset-row-pill ${badge.tone || ''}`}>{badge.text}</span>}
        </div>
        {description && <p className="vset-row-desc">{description}</p>}
      </div>
      <div className={`vset-row-control ${inline ? 'is-inline' : ''}`}>{children}</div>
    </div>
  );
}

export function SettingToggle({
  rowKey,
  highlightedKey,
  id,
  title,
  badge,
  description,
  checked,
  onChange,
  metaChip,
}) {
  const isHighlighted = Boolean(rowKey && highlightedKey === rowKey);
  return (
    <div
      className={`vset-row ${isHighlighted ? 'is-highlighted' : ''}`}
      data-setting-row={rowKey || undefined}
    >
      <div className="vset-row-info">
        <div className="vset-row-title-line">
          <label htmlFor={id} className="vset-row-title">
            {title}
          </label>
          {badge && <span className={`vset-row-pill ${badge.tone || ''}`}>{badge.text}</span>}
          {metaChip && <span className="tag">{metaChip}</span>}
        </div>
        {description && <p className="vset-row-desc">{description}</p>}
      </div>
      <div className="vset-row-control is-inline">
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={Boolean(checked)}
          className={`vset-switch ${checked ? 'on' : ''}`}
          onClick={() => onChange(!checked)}
        >
          <span className="vset-switch-thumb" />
        </button>
      </div>
    </div>
  );
}
