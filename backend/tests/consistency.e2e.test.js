import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createPglitePool } from '../src/config/db.js';
import { initializeDatabase } from '../src/database/initDb.js';
import { createApp } from '../src/app.js';
import { createAuthRepository } from '../src/modules/auth/auth.repository.js';
import { createAccountsRepository } from '../src/modules/accounts/accounts.repository.js';
import { createTradesRepository } from '../src/modules/trades/trades.repository.js';
import { createAnalyticsRepository } from '../src/modules/analytics/analytics.repository.js';
import { createPropRefereeRepository } from '../src/modules/accounts/propReferee.repository.js';
import { createAchievementsRepository } from '../src/modules/achievements/achievements.repository.js';
import { createPropLedgerRepository } from '../src/modules/propFirms/propLedger.repository.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function sendRequest(server, { method = 'GET', path, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function signToken(userId) {
  return jwt.sign({ email: 'sync-e2e@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Cross-Module Trade & P&L Consistency End-to-End (PGlite)', () => {
  it('keeps Journal, Accounts, Dashboard, Analytics, Calendar, and Prop Command Center 100% synchronized', async () => {
    const dbPool = createPglitePool();
    await initializeDatabase(dbPool);

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      authRepository: createAuthRepository(dbPool),
      accountsRepository: createAccountsRepository(dbPool),
      tradesRepository: createTradesRepository(dbPool),
      analyticsRepository: createAnalyticsRepository(dbPool),
      propRefereeRepository: createPropRefereeRepository(dbPool),
      achievementsRepository: createAchievementsRepository(dbPool),
      propLedgerRepository: createPropLedgerRepository(dbPool),
      rateLimitEnabled: false,
    });

    const userId = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, 'sync-e2e@example.com', 'hash', 'Consistency Auditor')`,
      [userId]
    );

    const server = app.listen(0);
    const token = signToken(userId);
    const authHeaders = { Authorization: `Bearer ${token}` };

    try {
      // Create multiple accounts mirroring real-world multi-account portfolio
      const createAcc = (body) =>
        sendRequest(server, {
          method: 'POST',
          path: '/api/accounts',
          headers: authHeaders,
          body,
        });

      const liveRes = await createAcc({
        accountName: 'Exness Live #1',
        accountType: 'LIVE',
        brokerOrFirmName: 'Exness',
        startingBalance: '10000',
        currency: 'USD',
      });
      assert.equal(liveRes.status, 201);

      const e8EmptyRes = await createAcc({
        accountName: 'E8 Markets 10K #1 (Unused)',
        accountType: 'PROP_CHALLENGE',
        brokerOrFirmName: 'E8 Markets',
        startingBalance: '10000',
        currency: 'USD',
        propFirmRules: {
          propFirmName: 'E8 Markets',
          challengeType: '1-STEP',
          drawdownType: 'EOD_TRAILING',
          phase1TargetAmount: '1000',
          profitTargetAmount: '1000',
          maxOverallDrawdownAmount: '600',
        },
      });
      assert.equal(e8EmptyRes.status, 201);

      const e8ActiveRes = await createAcc({
        accountName: 'E8 Markets 10K #1',
        accountType: 'PROP_CHALLENGE',
        brokerOrFirmName: 'E8 Markets',
        startingBalance: '10000',
        currency: 'USD',
        propFirmRules: {
          propFirmName: 'E8 Markets',
          challengeType: '1-STEP',
          drawdownType: 'EOD_TRAILING',
          phase1TargetAmount: '1000',
          profitTargetAmount: '1000',
          maxOverallDrawdownAmount: '600',
        },
      });
      assert.equal(e8ActiveRes.status, 201);
      const e8Id = e8ActiveRes.body.data.account.id;

      const hhhRes = await createAcc({
        accountName: 'hhh',
        accountType: 'PROP_CHALLENGE',
        brokerOrFirmName: 'Maven Trading',
        startingBalance: '5000',
        currency: 'USD',
        propFirmRules: {
          propFirmName: 'Maven Trading',
          challengeType: '2-STEP',
          drawdownType: 'STATIC',
          phase1TargetAmount: '400',
          phase2TargetAmount: '250',
          profitTargetAmount: '400',
          maxOverallDrawdownAmount: '400',
        },
      });
      assert.equal(hhhRes.status, 201);
      const hhhId = hhhRes.body.data.account.id;

      const mavenRes = await createAcc({
        accountName: 'Maven Trading 50K #1',
        accountType: 'PROP_CHALLENGE',
        brokerOrFirmName: 'Maven Trading',
        startingBalance: '50000',
        currency: 'USD',
        propFirmRules: {
          propFirmName: 'Maven Trading',
          challengeType: '1-STEP',
          drawdownType: 'EOD_TRAILING',
          phase1TargetAmount: '4000',
          profitTargetAmount: '4000',
          maxOverallDrawdownAmount: '2500',
        },
      });
      assert.equal(mavenRes.status, 201);
      const mavenId = mavenRes.body.data.account.id;

      // Log 3 closed winning trades (+150.00, +0.03, +85.06 = +235.09) + 1 MISSED trade
      const logTrade = (body) =>
        sendRequest(server, {
          method: 'POST',
          path: '/api/trades',
          headers: authHeaders,
          body,
        });

      assert.equal(
        (
          await logTrade({
            accountId: e8Id,
            tradeDate: '2026-11-05',
            pair: 'XAUUSD',
            position: 'BUY',
            status: 'CLOSED',
            outcome: 'WIN',
            netResult: '150.00',
            rMultiple: 4,
          })
        ).status,
        201
      );
      assert.equal(
        (
          await logTrade({
            accountId: hhhId,
            tradeDate: '2026-11-29',
            pair: 'EURUSD',
            position: 'BUY',
            status: 'CLOSED',
            outcome: 'WIN',
            netResult: '0.03',
            rMultiple: 0.25,
          })
        ).status,
        201
      );
      assert.equal(
        (
          await logTrade({
            accountId: mavenId,
            tradeDate: '2026-11-30',
            pair: 'GBPUSD',
            position: 'BUY',
            status: 'CLOSED',
            outcome: 'WIN',
            netResult: '85.06',
            rMultiple: 2.25,
          })
        ).status,
        201
      );

      // Add a MISSED trade setup on live account — must NOT count toward closed trades or Net P&L
      assert.equal(
        (
          await logTrade({
            accountId: liveRes.body.data.account.id,
            tradeDate: '2026-11-30',
            pair: 'NAS100',
            position: 'SELL',
            status: 'CLOSED',
            outcome: 'MISSED',
            netResult: '0',
          })
        ).status,
        201
      );

      const [
        tradesRes,
        accountsRes,
        dashboardRes,
        hubRes,
        perfRes,
        stratRes,
        psychRes,
        calRes,
        cmdRes,
      ] = await Promise.all([
        sendRequest(server, { path: '/api/trades?limit=50', headers: authHeaders }),
        sendRequest(server, { path: '/api/accounts', headers: authHeaders }),
        sendRequest(server, { path: '/api/analytics/dashboard', headers: authHeaders }),
        sendRequest(server, { path: '/api/analytics/hub', headers: authHeaders }),
        sendRequest(server, { path: '/api/analytics/performance', headers: authHeaders }),
        sendRequest(server, { path: '/api/analytics/strategies', headers: authHeaders }),
        sendRequest(server, { path: '/api/analytics/psychology', headers: authHeaders }),
        sendRequest(server, { path: '/api/calendar?month=2026-11', headers: authHeaders }),
        sendRequest(server, { path: '/api/prop-firms/command-center', headers: authHeaders }),
      ]);

      // 1. Journal (/api/trades)
      assert.equal(tradesRes.status, 200);
      const executedJournalTrades = tradesRes.body.data.trades.filter(
        (t) => t.outcome !== 'MISSED' && t.status === 'CLOSED'
      );
      assert.equal(executedJournalTrades.length, 3);
      const journalNetSum = executedJournalTrades.reduce((s, t) => s + Number(t.netResult), 0);
      assert.equal(Number(journalNetSum.toFixed(2)), 235.09);

      // 2. Accounts (/api/accounts) — excludes MISSED, matches individual & sum
      assert.equal(accountsRes.status, 200);
      const accs = accountsRes.body.data.accounts;
      assert.equal(accs.find((a) => a.id === e8Id)?.netProfitLoss, '150.00');
      assert.equal(accs.find((a) => a.id === hhhId)?.netProfitLoss, '0.03');
      assert.equal(accs.find((a) => a.id === mavenId)?.netProfitLoss, '85.06');
      assert.equal(accs.find((a) => a.id === liveRes.body.data.account.id)?.totalClosedTrades, 0);
      const accTotalClosed = accs.reduce((s, a) => s + Number(a.totalClosedTrades), 0);
      const accTotalNet = accs.reduce((s, a) => s + Number(a.netProfitLoss), 0);
      assert.equal(accTotalClosed, 3);
      assert.equal(Number(accTotalNet.toFixed(2)), 235.09);

      // 3. Dashboard (/api/analytics/dashboard)
      assert.equal(dashboardRes.status, 200);
      assert.equal(dashboardRes.body.data.totalClosedTrades, 3);
      assert.equal(dashboardRes.body.data.netProfitLoss, '235.09');
      assert.equal(dashboardRes.body.data.currentWinStreak, 3);

      // 4. Analytics Hub (/api/analytics/hub)
      assert.equal(hubRes.status, 200);
      assert.equal(hubRes.body.data.overview.totalClosedTrades, 3);
      assert.equal(hubRes.body.data.overview.missedTradesCount, 1);
      assert.equal(hubRes.body.data.overview.netProfitLoss, 235.09);
      assert.equal(hubRes.body.data.equity.equityCurve.length, 4);

      // 5. Analytics Performance / Strategies / Psychology
      assert.equal(perfRes.status, 200);
      assert.equal(perfRes.body.data.metrics.totalClosedTrades, 3);
      assert.equal(perfRes.body.data.metrics.netProfitLoss, '235.09');

      assert.equal(stratRes.status, 200);
      const stratTotalTrades = stratRes.body.data.strategies.reduce((s, r) => s + Number(r.totalClosedTrades), 0);
      assert.equal(stratTotalTrades, 3);

      assert.equal(psychRes.status, 200);
      assert.equal(psychRes.body.data.totalClosedTradesAnalyzed, 3);

      // 6. Calendar (/api/calendar?month=2026-11)
      assert.equal(calRes.status, 200);
      assert.equal(calRes.body.data.monthlySummary.totalTrades, 3);
      assert.equal(calRes.body.data.monthlySummary.netProfitLoss, '235.09');

      // 7. Prop Tracker (/api/prop-firms/command-center)
      assert.equal(cmdRes.status, 200);
      const propAccounts = cmdRes.body.data.accounts;
      assert.equal(propAccounts.find((a) => a.accountId === e8Id)?.currentPhaseNetPnl, 150);
      assert.equal(propAccounts.find((a) => a.accountId === hhhId)?.currentPhaseNetPnl, 0.03);
      assert.equal(propAccounts.find((a) => a.accountId === mavenId)?.currentPhaseNetPnl, 85.06);
      const propTotalPnl = propAccounts.reduce((s, a) => s + Number(a.currentPhaseNetPnl || 0), 0);
      assert.equal(Number(propTotalPnl.toFixed(2)), 235.09);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await dbPool.end();
    }
  });
});
