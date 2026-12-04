import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  apiRequest,
  buildQueryString,
  getAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from '../src/api/client.js';
import { liveAccountsApi } from '../src/api/liveAccounts.js';
import {
  formatAccountTypeLabel,
  formatCurrencyAmount,
  getStatusBadgeClass,
} from '../src/utils/formatters.js';
import {
  DEFAULT_PROP_FIRM_PRESETS,
  computeAmountFromBalance,
  formatShortBalance,
} from '../src/utils/propFirmPresets.js';
import {
  SYMBOLS_CATALOG,
  filterSymbolsCatalog,
  findSymbolMeta,
  normalizeSymbolKey,
} from '../src/config/symbolsCatalog.js';

describe('Frontend API Client & Formatters', () => {
  it('attaches in-memory Bearer token and performs single-flight silent refresh on 401', async () => {
    const originalFetch = globalThis.fetch;
    let refreshCalls = 0;
    const seenAuthHeaders = [];

    setAccessToken('expired_token');

    globalThis.fetch = async (url, init = {}) => {
      if (url === '/api/auth/refresh') {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'fresh_token' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      seenAuthHeaders.push(init.headers?.Authorization || null);

      if (init.headers?.Authorization === 'Bearer expired_token') {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'TOKEN_EXPIRED', message: 'Access token has expired.' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, data: { accounts: [] } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      const res = await apiRequest('/api/accounts');
      assert.equal(res.success, true);
      assert.equal(refreshCalls, 1);
      assert.equal(getAccessToken(), 'fresh_token');
      assert.deepEqual(seenAuthHeaders, ['Bearer expired_token', 'Bearer fresh_token']);
    } finally {
      globalThis.fetch = originalFetch;
      setAccessToken(null);
    }
  });

  it('invokes session expired handler when silent refresh fails', async () => {
    const originalFetch = globalThis.fetch;
    let expiredCalled = false;
    setAccessToken('bad_token');
    setSessionExpiredHandler(() => {
      expiredCalled = true;
    });

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );

    try {
      await assert.rejects(() => apiRequest('/api/accounts'), /Invalid token/);
      assert.equal(expiredCalled, true);
      assert.equal(getAccessToken(), null);
    } finally {
      globalThis.fetch = originalFetch;
      setSessionExpiredHandler(null);
    }
  });

  it('formats currency amounts, account type labels, query strings, and exposes domain API helpers', () => {
    assert.equal(formatCurrencyAmount(null, 'USD'), '—');
    assert.match(formatCurrencyAmount('1250.50', 'USD'), /1,250\.50/);
    assert.equal(formatAccountTypeLabel('PROP_CHALLENGE'), 'Prop Challenge');
    assert.equal(getStatusBadgeClass('ACTIVE'), 'badge-success');
    assert.equal(getStatusBadgeClass('FAILED'), 'badge-danger');
    assert.equal(getStatusBadgeClass('ARCHIVED'), 'badge-muted');
    assert.equal(buildQueryString({ accountId: '123', empty: '', skip: null }), '?accountId=123');
    assert.ok(typeof api.auth.login === 'function');
    assert.ok(typeof api.accounts.create === 'function');
    assert.ok(typeof api.accounts.resetChallenge === 'function');
    assert.ok(typeof api.trades.list === 'function');
    assert.ok(typeof api.strategies.list === 'function');
    assert.ok(typeof api.journals.list === 'function');
    assert.ok(typeof api.analytics.dashboard === 'function');
    assert.ok(typeof api.calendar.get === 'function');
    assert.ok(typeof api.auth.demo === 'function');
    assert.ok(typeof api.propFirms.presets === 'function');
    assert.ok(typeof api.propFirms.commandCenter === 'function');
    assert.ok(typeof api.propFirms.evaluation === 'function');
    assert.ok(typeof api.propFirms.createPayout === 'function');
    assert.ok(typeof api.propFirms.deletePayout === 'function');
    assert.ok(typeof api.propFirms.createExpense === 'function');
    assert.ok(typeof api.propFirms.markBreached === 'function');
    assert.ok(typeof api.propFirms.promotePhase === 'function');
    assert.ok(typeof api.liveAccounts.commandCenter === 'function');
    assert.ok(typeof api.liveAccounts.cockpit === 'function');
    assert.ok(typeof api.liveAccounts.createCashflow === 'function');
    assert.ok(typeof api.liveAccounts.deleteCashflow === 'function');
    assert.ok(typeof api.liveAccounts.updateGoal === 'function');
    assert.ok(typeof liveAccountsApi.getCommandCenter === 'function');
    assert.ok(typeof liveAccountsApi.getCockpit === 'function');
    assert.ok(typeof liveAccountsApi.createCashflow === 'function');
    assert.ok(typeof liveAccountsApi.deleteCashflow === 'function');
    assert.ok(typeof liveAccountsApi.updateGoal === 'function');
    assert.ok(typeof api.achievements.list === 'function');
    assert.ok(typeof api.reports.downloadTradesCsv === 'function');
    assert.ok(typeof api.reports.downloadPdf === 'function');
    assert.ok(typeof api.trades.exportCsv === 'function');

    assert.ok(DEFAULT_PROP_FIRM_PRESETS.length >= 7);
    assert.equal(computeAmountFromBalance('100000', '10.00'), '10000.00');
    assert.equal(formatShortBalance('50000'), '$50K');

    assert.ok(SYMBOLS_CATALOG.length >= 50);
    assert.equal(normalizeSymbolKey('eur/usd'), 'EURUSD');
    assert.equal(findSymbolMeta('XAU/USD')?.symbol, 'XAUUSD');
    assert.equal(findSymbolMeta('CADCHF')?.base, 'CAD');
    assert.ok(filterSymbolsCatalog('gold', 'FOREX').some((s) => s.symbol === 'XAUUSD'));
    assert.ok(filterSymbolsCatalog('nas', 'INDICES').some((s) => s.symbol === 'NAS100'));
    assert.ok(filterSymbolsCatalog('bitcoin', 'CRYPTO').some((s) => s.symbol === 'BTCUSDT'));
    assert.ok(filterSymbolsCatalog('nvidia', 'STOCKS').some((s) => s.symbol === 'NVDA'));
  });

  it('downloads CSV/PDF blobs cleanly via downloadApiFile with Content-Disposition filename parsing', async () => {
    const originalFetch = globalThis.fetch;
    setAccessToken('valid_token');

    globalThis.fetch = async (url, init = {}) => {
      assert.equal(init.headers?.Authorization, 'Bearer valid_token');
      assert.ok(url.includes('/api/trades/export/csv'));
      return new Response('Trade Date,Pair\r\n2026-11-28,EUR/USD', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="trades-custom.csv"',
        },
      });
    };

    try {
      const result = await api.trades.exportCsv({ pair: 'EUR/USD' });
      assert.equal(result.filename, 'trades-custom.csv');
      assert.match(await result.blob.text(), /EUR\/USD/);
    } finally {
      globalThis.fetch = originalFetch;
      setAccessToken(null);
    }
  });
});
