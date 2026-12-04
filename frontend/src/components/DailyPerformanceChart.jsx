import { formatCurrencyAmount } from '../utils/formatters.js';

export default function DailyPerformanceChart({ days = [], currency = 'USD' }) {
  if (!days || days.length === 0) {
    return <p className="muted">Record closed trades to see daily P/L bars.</p>;
  }

  const slice = days.slice(-14); // Keep chart readable on desktop & mobile
  const values = slice.map((d) => Number(d.netProfitLoss || 0));
  const maxAbs = Math.max(...values.map((v) => Math.abs(v)), 1);

  const width = 640;
  const height = 190;
  const midY = height / 2;
  const maxBarH = height / 2 - 22;
  const slotW = (width - 24) / slice.length;
  const barW = Math.max(8, Math.min(28, slotW * 0.62));

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Daily performance bar chart"
      >
        <line x1="12" y1={midY} x2={width - 12} y2={midY} stroke="var(--border)" strokeWidth="1" />
        {slice.map((d, idx) => {
          const val = Number(d.netProfitLoss || 0);
          const barH = Math.max(3, (Math.abs(val) / maxAbs) * maxBarH);
          const x = 12 + idx * slotW + (slotW - barW) / 2;
          const y = val >= 0 ? midY - barH : midY;
          const fill = val > 0 ? 'var(--success)' : val < 0 ? 'var(--danger)' : 'var(--warning)';

          return (
            <g key={d.date}>
              <rect x={x} y={y} width={barW} height={barH} rx="3" fill={fill} />
              <title>
                {d.date}: {formatCurrencyAmount(d.netProfitLoss, currency)} ({d.tradeCount} trades)
              </title>
            </g>
          );
        })}
      </svg>
      <div className="actions-row" style={{ justifyContent: 'space-between', marginTop: '0.4rem' }}>
        <span className="muted">Showing last {slice.length} trading day(s)</span>
        <span className="muted">Peak day magnitude: {formatCurrencyAmount(maxAbs, currency)}</span>
      </div>
    </div>
  );
}
