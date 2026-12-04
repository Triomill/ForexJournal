let inMemoryAccessToken = null;
let refreshPromise = null;
let onSessionExpired = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function buildQueryString(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function performRawFetch(path, options = {}, tokenOverride = undefined) {
  const token = tokenOverride !== undefined ? tokenOverride : inMemoryAccessToken;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers,
  });

  if (options.rawResponse) {
    return { response, payload: null };
  }

  const payload = await response.json().catch(() => null);
  return { response, payload };
}

/**
 * Single-flight refresh call so multiple concurrent 401s share one POST /api/auth/refresh request.
 */
export async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = performRawFetch('/api/auth/refresh', { method: 'POST' }, null)
      .then(({ response, payload }) => {
        if (!response.ok || !payload?.data?.accessToken) {
          setAccessToken(null);
          return null;
        }
        setAccessToken(payload.data.accessToken);
        return payload.data;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { skipAuthRefresh = false, ...fetchOptions } = options;
  let { response, payload } = await performRawFetch(path, fetchOptions);

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/register') &&
    !path.startsWith('/api/auth/refresh')
  ) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.accessToken) {
      ({ response, payload } = await performRawFetch(path, fetchOptions, refreshed.accessToken));
    } else if (typeof onSessionExpired === 'function') {
      onSessionExpired();
    }
  }

  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    throw new ApiError(message, {
      status: response.status,
      code: payload?.error?.code || 'API_ERROR',
      details: payload?.error?.details || null,
    });
  }

  return payload;
}

function extractFilename(dispositionHeader, fallbackName) {
  if (!dispositionHeader) return fallbackName;
  const match = /filename="?([^";]+)"?/i.exec(dispositionHeader);
  return match?.[1] || fallbackName;
}

export async function downloadApiFile(path, fallbackFilename = 'export') {
  let { response } = await performRawFetch(path, { method: 'GET', rawResponse: true });

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.accessToken) {
      ({ response } = await performRawFetch(
        path,
        { method: 'GET', rawResponse: true },
        refreshed.accessToken
      ));
    } else if (typeof onSessionExpired === 'function') {
      onSessionExpired();
    }
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    throw new ApiError(errPayload?.error?.message || `Download failed (${response.status})`, {
      status: response.status,
      code: errPayload?.error?.code || 'DOWNLOAD_ERROR',
      details: errPayload?.error?.details || null,
    });
  }

  const blob = await response.blob();
  const filename = extractFilename(response.headers.get('content-disposition'), fallbackFilename);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return { blob, filename };
}

/**
 * Domain API helpers covering every backend module.
 */
export const api = {
  auth: {
    providers: () => apiRequest('/api/auth/providers', { skipAuthRefresh: true }),
    register: (body) =>
      apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    verifyEmail: (body) =>
      apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    resendVerification: (body) =>
      apiRequest('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    login: (body) =>
      apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    forgotPassword: (body) =>
      apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    resetPassword: (body) =>
      apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    getGoogleStartUrl: ({ rememberMe = true, next = '/dashboard' } = {}) =>
      `/api/auth/google/start${buildQueryString({
        remember: rememberMe ? 'true' : 'false',
        next,
      })}`,
    startGoogleLink: () => apiRequest('/api/auth/google/link-intent', { method: 'POST' }),
    unlinkGoogle: () => apiRequest('/api/auth/providers/google', { method: 'DELETE' }),
    demo: (reset = false) =>
      apiRequest('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ reset }),
        skipAuthRefresh: true,
      }),
    resetDemo: () => apiRequest('/api/auth/demo/reset', { method: 'POST' }),
    refresh: () => refreshAccessToken(),
    logout: () =>
      apiRequest('/api/auth/logout', { method: 'POST', skipAuthRefresh: true }),
    logoutAll: () => apiRequest('/api/auth/logout-all', { method: 'POST' }),
    me: () => apiRequest('/api/auth/me'),
    updateProfile: (body) =>
      apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    changePassword: (body) =>
      apiRequest('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    setPassword: (body) =>
      apiRequest('/api/auth/set-password', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    requestEmailChange: (body) =>
      apiRequest('/api/auth/email-change/request', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    confirmEmailChange: (body) =>
      apiRequest('/api/auth/email-change/confirm', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    confirmEmailChangeToken: (body) =>
      apiRequest('/api/auth/email-change/confirm-token', {
        method: 'POST',
        body: JSON.stringify(body),
        skipAuthRefresh: true,
      }),
    cancelEmailChange: () =>
      apiRequest('/api/auth/email-change/cancel', { method: 'POST' }),
    deleteAccount: (body) =>
      apiRequest('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify(body),
      }),
    exportBackup: () =>
      downloadApiFile('/api/auth/export', 'forex-journal-backup.json'),
  },

  accounts: {
    list: (filters) => apiRequest(`/api/accounts${buildQueryString(filters)}`),
    get: (id) => apiRequest(`/api/accounts/${id}`),
    create: (body) =>
      apiRequest('/api/accounts', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) =>
      apiRequest(`/api/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    updateRiskSettings: (id, body) =>
      apiRequest(`/api/accounts/${id}/risk-settings`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    updatePropFirmRules: (id, body) =>
      apiRequest(`/api/accounts/${id}/prop-firm-rules`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    resetChallenge: (id, body = {}) =>
      apiRequest(`/api/accounts/${id}/reset-challenge`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    archive: (id) => apiRequest(`/api/accounts/${id}/archive`, { method: 'POST' }),
    remove: (id, confirmDeleteTrades = false) =>
      apiRequest(
        `/api/accounts/${id}${confirmDeleteTrades ? '?confirmDeleteTrades=true' : ''}`,
        { method: 'DELETE' }
      ),
  },

  strategies: {
    list: (filters) => apiRequest(`/api/strategies${buildQueryString(filters)}`),
    get: (id) => apiRequest(`/api/strategies/${id}`),
    create: (body) =>
      apiRequest('/api/strategies', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) =>
      apiRequest(`/api/strategies/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    archive: (id) => apiRequest(`/api/strategies/${id}/archive`, { method: 'POST' }),
    remove: (id) => apiRequest(`/api/strategies/${id}`, { method: 'DELETE' }),
  },

  backtests: {
    list: (filters) => apiRequest(`/api/backtests${buildQueryString(filters)}`),
    create: (body) =>
      apiRequest('/api/backtests', { method: 'POST', body: JSON.stringify(body) }),
    get: (id) => apiRequest(`/api/backtests/${id}`),
    update: (id, body) =>
      apiRequest(`/api/backtests/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id) => apiRequest(`/api/backtests/${id}`, { method: 'DELETE' }),
    promoteStrategy: (id) =>
      apiRequest(`/api/backtests/${id}/promote-strategy`, { method: 'POST' }),
    addTrade: (sessionId, body) =>
      apiRequest(`/api/backtests/${sessionId}/trades`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateTrade: (sessionId, tradeId, body) =>
      apiRequest(`/api/backtests/${sessionId}/trades/${tradeId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    removeTrade: (sessionId, tradeId) =>
      apiRequest(`/api/backtests/${sessionId}/trades/${tradeId}`, { method: 'DELETE' }),
    uploadScreenshots: (sessionId, tradeId, formData) =>
      apiRequest(`/api/backtests/${sessionId}/trades/${tradeId}/screenshots`, {
        method: 'POST',
        body: formData,
      }),
    deleteScreenshot: (sessionId, tradeId, screenshotId) =>
      apiRequest(`/api/backtests/${sessionId}/trades/${tradeId}/screenshots/${screenshotId}`, {
        method: 'DELETE',
      }),
  },

  trades: {
    list: (filters) => apiRequest(`/api/trades${buildQueryString(filters)}`),
    get: (id) => apiRequest(`/api/trades/${id}`),
    create: (body) =>
      apiRequest('/api/trades', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) =>
      apiRequest(`/api/trades/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    duplicate: (id) => apiRequest(`/api/trades/${id}/duplicate`, { method: 'POST' }),
    remove: (id) => apiRequest(`/api/trades/${id}`, { method: 'DELETE' }),
    uploadScreenshots: (id, formData) =>
      apiRequest(`/api/trades/${id}/screenshots`, { method: 'POST', body: formData }),
    deleteScreenshot: (id, screenshotId) =>
      apiRequest(`/api/trades/${id}/screenshots/${screenshotId}`, { method: 'DELETE' }),
    exportCsv: (filters) =>
      downloadApiFile(
        `/api/trades/export/csv${buildQueryString(filters)}`,
        'forex-trades.csv'
      ),
  },

  journals: {
    list: (filters) => apiRequest(`/api/journals${buildQueryString(filters)}`),
    get: (id) => apiRequest(`/api/journals/${id}`),
    create: (body) =>
      apiRequest('/api/journals', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) =>
      apiRequest(`/api/journals/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id) => apiRequest(`/api/journals/${id}`, { method: 'DELETE' }),
    uploadScreenshots: (id, formData) =>
      apiRequest(`/api/journals/${id}/screenshots`, { method: 'POST', body: formData }),
    deleteScreenshot: (id, screenshotId) =>
      apiRequest(`/api/journals/${id}/screenshots/${screenshotId}`, { method: 'DELETE' }),
  },

  analytics: {
    hub: (filters) => apiRequest(`/api/analytics${buildQueryString(filters)}`),
    dashboard: (filters) =>
      apiRequest(`/api/analytics/dashboard${buildQueryString(filters)}`),
    performance: (filters) =>
      apiRequest(`/api/analytics/performance${buildQueryString(filters)}`),
    time: (filters) => apiRequest(`/api/analytics/time${buildQueryString(filters)}`),
    risk: (filters) => apiRequest(`/api/analytics/risk${buildQueryString(filters)}`),
    psychology: (filters) =>
      apiRequest(`/api/analytics/psychology${buildQueryString(filters)}`),
    strategies: (filters) =>
      apiRequest(`/api/analytics/strategies${buildQueryString(filters)}`),
    accountsComparison: (filters) =>
      apiRequest(`/api/analytics/accounts-comparison${buildQueryString(filters)}`),
    propFirm: (filters) =>
      apiRequest(`/api/analytics/prop-firm${buildQueryString(filters)}`),
  },

  calendar: {
    get: (filters) => apiRequest(`/api/calendar${buildQueryString(filters)}`),
  },

  propFirms: {
    presets: () => apiRequest('/api/prop-firms/presets', { skipAuthRefresh: true }),
    commandCenter: () => apiRequest('/api/prop-firms/command-center'),
    evaluations: () => apiRequest('/api/prop-firms/evaluations'),
    evaluation: (accountId) => apiRequest(`/api/prop-firms/evaluations/${accountId}`),
    createPayout: (accountId, body) =>
      apiRequest(`/api/prop-firms/${accountId}/payouts`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    deletePayout: (payoutId) =>
      apiRequest(`/api/prop-firms/payouts/${payoutId}`, { method: 'DELETE' }),
    createExpense: (accountId, body) =>
      apiRequest(`/api/prop-firms/${accountId}/expenses`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    markBreached: (accountId, body) =>
      apiRequest(`/api/prop-firms/${accountId}/mark-breached`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    promotePhase: (accountId, body = {}) =>
      apiRequest(`/api/prop-firms/${accountId}/promote-phase`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  liveAccounts: {
    commandCenter: (params = {}) =>
      apiRequest(`/api/live-accounts/command-center${buildQueryString(params)}`),
    cockpit: (accountId) => apiRequest(`/api/live-accounts/${accountId}/cockpit`),
    createCashflow: (accountId, body) =>
      apiRequest(`/api/live-accounts/${accountId}/cashflows`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    deleteCashflow: (cashflowId) =>
      apiRequest(`/api/live-accounts/cashflows/${cashflowId}`, { method: 'DELETE' }),
    updateGoal: (accountId, targetBalance) =>
      apiRequest(`/api/live-accounts/${accountId}/goal`, {
        method: 'PATCH',
        body: JSON.stringify({ targetBalance }),
      }),
  },

  achievements: {
    list: (accountId = null) =>
      apiRequest(`/api/achievements${accountId ? buildQueryString({ accountId }) : ''}`),
    sync: (accountId = null) =>
      apiRequest(`/api/achievements/sync${accountId ? buildQueryString({ accountId }) : ''}`, {
        method: 'POST',
      }),
    create: (body) =>
      apiRequest('/api/achievements', { method: 'POST', body: JSON.stringify(body) }),
    uploadCertificate: (id, formData) =>
      apiRequest(`/api/achievements/${id}/certificate`, { method: 'POST', body: formData }),
    deleteCertificate: (id) =>
      apiRequest(`/api/achievements/${id}/certificate`, { method: 'DELETE' }),
    remove: (id) => apiRequest(`/api/achievements/${id}`, { method: 'DELETE' }),
  },

  reports: {
    history: () => apiRequest('/api/reports/history'),
    summary: (filters) => apiRequest(`/api/reports/summary${buildQueryString(filters)}`),
    downloadTradesCsv: (filters) =>
      downloadApiFile(
        `/api/reports/export/trades.csv${buildQueryString(filters)}`,
        'forex-trades.csv'
      ),
    downloadCsv: (filters) =>
      downloadApiFile(
        `/api/reports/export/csv${buildQueryString(filters)}`,
        'forex-report.csv'
      ),
    downloadPdf: (filters) =>
      downloadApiFile(
        `/api/reports/export/pdf${buildQueryString(filters)}`,
        'forex-report.pdf'
      ),
  },
};
