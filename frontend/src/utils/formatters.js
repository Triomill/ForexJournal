export function formatCurrencyAmount(amount, currency = 'USD') {
  if (amount === null || amount === undefined || amount === '') {
    return '—';
  }

  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return `${amount} ${currency}`;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${numeric.toFixed(2)} ${currency}`;
  }
}

export function formatAccountTypeLabel(accountType) {
  const labels = {
    LIVE: 'Live',
    DEMO: 'Demo',
    PROP_CHALLENGE: 'Prop Challenge',
    PROP_FUNDED: 'Prop Funded',
  };
  return labels[accountType] || accountType;
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'ACTIVE':
    case 'PASSED':
      return 'badge-success';
    case 'SUSPENDED':
      return 'badge-warning';
    case 'FAILED':
      return 'badge-danger';
    case 'ARCHIVED':
    default:
      return 'badge-muted';
  }
}
