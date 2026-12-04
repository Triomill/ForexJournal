import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function signToken(userId, email = 'trader@example.com') {
  return jwt.sign({ email, role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

function sendHttpRequest(server, { method = 'GET', path, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      `http://127.0.0.1:${port}${path}`,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          const contentType = res.headers['content-type'] || '';
          const parsedBody =
            contentType.includes('application/json') && buffer.length > 0
              ? JSON.parse(buffer.toString('utf8'))
              : null;
          resolve({
            status: res.statusCode,
            headers: res.headers,
            buffer,
            text: buffer.toString('utf8'),
            body: parsedBody,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function createInMemoryRepositories({ userId, accounts, trades }) {
  const reports = [];
  const refreshTokens = new Map();
  const demoUserId = crypto.randomUUID();
  const users = new Map([
    [
      userId,
      {
        id: userId,
        email: 'trader@example.com',
        display_name: 'Regular Trader',
        role: 'TRADER',
        reporting_currency: 'USD',
        theme: 'DARK',
        timezone: 'UTC',
        preferences: {},
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    [
      demoUserId,
      {
        id: demoUserId,
        email: 'demo@forexjournal.local',
        display_name: 'Demo Trader',
        role: 'TRADER',
        reporting_currency: 'USD',
        theme: 'DARK',
        timezone: 'UTC',
        preferences: { isDemo: true },
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
  ]);

  let demoResetCount = 0;

  return {
    getDemoResetCount: () => demoResetCount,
    authRepository: {
      async findUserById(id) {
        return users.get(id) || null;
      },
      async createRefreshToken(token) {
        const record = { id: crypto.randomUUID(), ...token };
        refreshTokens.set(token.tokenHash, record);
        return record;
      },
    },
    demoSeedService: {
      async ensureDemoUserAndPortfolio({ reset = false } = {}) {
        if (reset) demoResetCount += 1;
        return users.get(demoUserId);
      },
    },
    analyticsRepository: {
      async findAccountsByUser(uid, accountIds = null) {
        return accounts.filter(
          (a) => a.user_id === uid && (!accountIds || accountIds.includes(a.id))
        );
      },
      async findTradesForAnalytics(uid, filters = {}) {
        return trades.filter((t) => {
          if (t.user_id !== uid) return false;
          if (filters.accountIds && !filters.accountIds.includes(t.account_id)) return false;
          if (filters.pair && t.pair !== filters.pair) return false;
          if (filters.outcome && t.outcome !== filters.outcome) return false;
          return true;
        });
      },
      async findRiskSettingsByAccount() {
        return null;
      },
      async findPropFirmEvaluations() {
        return [];
      },
    },
    reportsRepository: {
      async recordGeneratedReport(uid, data) {
        const rec = {
          id: crypto.randomUUID(),
          user_id: uid,
          account_id: data.accountId || null,
          account_name: accounts.find((a) => a.id === data.accountId)?.name || null,
          report_type: data.reportType,
          export_format: data.exportFormat,
          filters: data.filters || {},
          storage_key: data.storageKey || null,
          created_at: new Date().toISOString(),
        };
        reports.push(rec);
        return rec;
      },
      async listReportHistory(uid) {
        return reports.filter((r) => r.user_id === uid).reverse();
      },
    },
  };
}

describe('Phase 5 — Prop Firm Presets, Live Demo Mode & CSV/PDF Reports (FR-011, FR-012)', () => {
  it('serves prop firm evaluation presets on /api/prop-firms/presets and /api/v1/prop-firms/presets', async () => {
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      rateLimitEnabled: false,
    });

    const server = app.listen(0);
    try {
      const res = await sendHttpRequest(server, { path: '/api/prop-firms/presets' });
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(Array.isArray(res.body.data.presets));
      const ftmo = res.body.data.presets.find((p) => p.id === 'ftmo-2step');
      assert.ok(ftmo);
      assert.equal(ftmo.propFirmName, 'FTMO');
      assert.equal(ftmo.profitTargetPercent, '10.00');
      assert.equal(ftmo.recommendedAmounts.profitTargetAmount, '10000.00');
      for (const expectedName of ['FundingPips', 'FundedNext', 'The5ers', 'Topstep', 'Apex']) {
        assert.ok(res.body.data.presets.some((p) => p.propFirmName === expectedName));
      }
    } finally {
      server.close();
    }
  });

  it('supports 1-click Live Demo login cookie/tokens and restricts /api/auth/demo/reset to demo users', async () => {
    const userId = crypto.randomUUID();
    const repos = createInMemoryRepositories({ userId, accounts: [], trades: [] });

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      rateLimitEnabled: false,
      authRepository: repos.authRepository,
      demoSeedService: repos.demoSeedService,
    });

    const server = app.listen(0);
    try {
      const demoRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/v1/auth/demo',
      });
      assert.equal(demoRes.status, 200);
      assert.equal(demoRes.body.data.user.email, 'demo@forexjournal.local');
      assert.equal(demoRes.body.data.user.preferences.isDemo, true);
      assert.ok(demoRes.body.data.accessToken);
      const setCookie = demoRes.headers['set-cookie']?.join('; ') || '';
      assert.ok(setCookie.includes('fj_refresh_token='));
      assert.ok(setCookie.includes('HttpOnly'));

      // Non-demo user cannot reset demo workspace
      const regularToken = signToken(userId);
      const forbiddenRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/auth/demo/reset',
        headers: { Authorization: `Bearer ${regularToken}` },
      });
      assert.equal(forbiddenRes.status, 403);

      // Demo user can reset demo workspace
      const resetRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/auth/demo/reset',
        headers: { Authorization: `Bearer ${demoRes.body.data.accessToken}` },
      });
      assert.equal(resetRes.status, 200);
      assert.equal(repos.getDemoResetCount(), 1);
    } finally {
      server.close();
    }
  });

  it('exports CSV (with formula injection protection & negative numbers intact), valid PDF 1.4, and logs report history', async () => {
    const userId = crypto.randomUUID();
    const accId = crypto.randomUUID();

    const accounts = [
      {
        id: accId,
        user_id: userId,
        name: 'Live ECN',
        account_type: 'LIVE',
        broker_or_firm: 'IC Markets',
        starting_balance: '10000.0000',
        currency: 'USD',
        status: 'ACTIVE',
        include_in_aggregates: true,
      },
    ];

    const trades = [
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: accId,
        account_name: 'Live ECN',
        account_currency: 'USD',
        strategy_id: null,
        strategy_name: 'London Sweep',
        trade_date: '2026-11-20',
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'CLOSED',
        net_result: '420.5000',
        outcome: 'WIN',
        entry_price: '1.080000',
        exit_price: '1.085000',
        lot_size: '1.0000',
        stop_loss: '1.078000',
        take_profit: '1.085000',
        commission: '-5.0000',
        swap: '0.0000',
        trading_session: 'LONDON',
        trade_grade: 'A',
        notes: '=CMD("calc") potential injection test',
        plan_compliance: true,
        entry_confidence: 8,
      },
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: accId,
        account_name: 'Live ECN',
        account_currency: 'USD',
        strategy_id: null,
        strategy_name: 'London Sweep',
        trade_date: '2026-11-21',
        pair: 'GBP/USD',
        position: 'SELL',
        status: 'CLOSED',
        net_result: '-185.0000',
        outcome: 'LOSS',
        entry_price: '1.265000',
        exit_price: '1.267000',
        lot_size: '1.0000',
        stop_loss: '1.267000',
        take_profit: '1.260000',
        commission: null,
        swap: null,
        trading_session: 'NEW_YORK',
        trade_grade: 'B',
        notes: 'Valid negative P/L should stay -185.00',
        plan_compliance: false,
        entry_confidence: 6,
      },
    ];

    const repos = createInMemoryRepositories({ userId, accounts, trades });
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      rateLimitEnabled: false,
      authRepository: repos.authRepository,
      analyticsRepository: repos.analyticsRepository,
      reportsRepository: repos.reportsRepository,
    });

    const server = app.listen(0);
    try {
      const token = signToken(userId);

      // Unauthenticated request blocked
      const unauth = await sendHttpRequest(server, { path: '/api/reports/export/trades.csv' });
      assert.equal(unauth.status, 401);

      // Filtered trades CSV via /api/trades/export/csv
      const csvRes = await sendHttpRequest(server, {
        path: `/api/trades/export/csv?accountId=${accId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(csvRes.status, 200);
      assert.ok(csvRes.headers['content-type'].includes('text/csv'));
      assert.ok(csvRes.text.includes('Trade Date,Account,Currency,Pair'));
      assert.ok(csvRes.text.includes("'=CMD"));
      assert.ok(csvRes.text.includes('-185.00'));

      // Strategy comparison PDF binary
      const pdfRes = await sendHttpRequest(server, {
        path: `/api/v1/reports/export/pdf?reportType=STRATEGY_PERFORMANCE&accountId=${accId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(pdfRes.status, 200);
      assert.ok(pdfRes.headers['content-type'].includes('application/pdf'));
      assert.ok(pdfRes.text.startsWith('%PDF-1.4'));
      assert.ok(pdfRes.text.trim().endsWith('%%EOF'));

      // Report audit history recorded
      const histRes = await sendHttpRequest(server, {
        path: '/api/reports/history',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(histRes.status, 200);
      assert.equal(histRes.body.data.history.length, 2);
      assert.equal(histRes.body.data.history[0].exportFormat, 'PDF');
      assert.equal(histRes.body.data.history[1].exportFormat, 'CSV');
    } finally {
      server.close();
    }
  });
});
