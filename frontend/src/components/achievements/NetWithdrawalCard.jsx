import { formatMoney } from '../analytics/chartUtils.js';

export default function NetWithdrawalCard({
  label,
  accentClass = 'accent-amber',
  totalAmount = 0,
  totalCount = 0,
  currency = 'USD',
  unitLabel = 'withdrawal',
}) {
  return (
    <div className={`card bt-kpi-card an-kpi-card ${accentClass}`}>
      <span className="bt-kpi-label">{label}</span>
      <strong className={`bt-kpi-value ${totalAmount > 0 ? 'text-profit' : ''}`}>
        {formatMoney(totalAmount ?? 0, currency, { compact: true })}
      </strong>
      <span className="muted bt-kpi-sub">
        {totalCount > 0
          ? `${totalCount} ${unitLabel}${totalCount === 1 ? '' : 's'}`
          : `No ${unitLabel}s yet`}
      </span>
    </div>
  );
}
