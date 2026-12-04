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
import { createStrategiesRepository } from '../src/modules/strategies/strategies.repository.js';
import { createTradesRepository } from '../src/modules/trades/trades.repository.js';
import { createAnalyticsRepository } from '../src/modules/analytics/analytics.repository.js';
import { createBacktestsRepository } from '../src/modules/backtests/backtests.repository.js';
import { computeBacktestStats } from '../src/modules/backtests/backtests.analytics.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function signToken(userId, email) {
  return jwt.sign({ sub: userId, email, role: 'TRADER' }, TEST_JWT_SECRET, { expiresIn: '15m' });
}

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

describe('Backtest Analytics Math — Unit Tests', () => {
  it('computes KPIs, multi-metric matrices (direction, session, weekday, grade, emotion, outcome), and MISSED exclusion', () => {
    const session = { startingBalance: 10000, riskPerTradePercent: 1, symbol: 'XAUUSD' };
    const trades = [
      { id: '1', tradeDate: '2026-10-01', symbol: 'XAUUSD', position: 'BUY', outcome: 'WIN', rMultiple: 3, simulatedPnl: 300, tradingSession: 'NY_AM', tradeGrade: 'S', emotions: ['Calm'], followedRules: true },
      { id: '2', tradeDate: '2026-10-02', symbol: 'XAUUSD', position: 'BUY', outcome: 'WIN', rMultiple: 2, simulatedPnl: 200, tradingSession: 'NY_AM', tradeGrade: 'A', emotions: ['Calm'], followedRules: true },
      // Peak = +5R / $10,500 -> next 2 losses drop to +3R / $10,300 -> maxDrawdownR = 2R
      { id: '3', tradeDate: '2026-10-03', symbol: 'XAUUSD', position: 'SELL', outcome: 'LOSS', rMultiple: -1, simulatedPnl: -100, tradingSession: 'LONDON', tradeGrade: 'B', emotions: ['FOMO'], followedRules: false },
      { id: '4', tradeDate: '2026-10-04', symbol: 'XAUUSD', position: 'SELL', outcome: 'LOSS', rMultiple: -1, simulatedPnl: -100, tradingSession: 'LONDON', tradeGrade: 'C', emotions: ['FOMO'], followedRules: true },
      { id: '5', tradeDate: '2026-10-05', symbol: 'XAUUSD', position: 'BUY', outcome: 'BREAK_EVEN', rMultiple: 0, simulatedPnl: 0, tradingSession: 'ASIA', tradeGrade: 'B', emotions: [], followedRules: true },
      { id: '6', tradeDate: '2026-10-06', symbol: 'XAUUSD', position: 'BUY', outcome: 'MISSED', rMultiple: 0, simulatedPnl: 0, tradingSession: 'NY_AM', tradeGrade: 'A', emotions: [], followedRules: true },
    ];

    const { kpis, metrics, matrices, breakdown } = computeBacktestStats(session, trades);

    assert.equal(kpis.totalTrades, 5); // MISSED excluded from executed trades
    assert.equal(kpis.missed, 1);
    assert.equal(kpis.wins, 2);
    assert.equal(kpis.losses, 2);
    assert.equal(kpis.breakEvens, 1);
    assert.equal(kpis.winRate, 40);
    assert.equal(kpis.totalR, 3);
    assert.equal(kpis.simulatedNetPnl, 300);
    assert.equal(kpis.currentSimulatedBalance, 10300);
    assert.equal(kpis.expectancyR, 0.6);
    assert.equal(kpis.expectancyDollar, 60);
    assert.equal(kpis.avgWinDollar, 250);
    assert.equal(kpis.avgLossDollar, 100);
    assert.equal(kpis.profitFactor, 2.5);
    assert.equal(kpis.maxDrawdownR, 2);
    assert.equal(kpis.ruleComplianceRate, 80); // 4 of 5 executed trades followed rules
    assert.equal(metrics.equityPoints.length, 6);
    assert.equal(matrices.byDirection.LONG.wins, 2);
    assert.equal(matrices.byDirection.SHORT.losses, 2);
    assert.equal(matrices.byDayOfWeek.length, 7);
    assert.equal(matrices.byGrade.find((g) => g.grade === 'S').totalR, 3);
    assert.equal(matrices.byEmotion[0].emotion, 'Calm');
    assert.equal(matrices.outcomeDistribution.totalLogged, 6);
    assert.equal(breakdown.bySession.NY_AM.totalR, 5);
  });
});

describe('Backtests API End-to-End Integration (PGlite & Cross-User Isolation)', () => {
  it('supports session CRUD, trade logging, automatic PnL calculation, MISSED zeroing, ownership isolation, and zero impact on live accounts', async () => {
    const dbPool = createPglitePool();
    await initializeDatabase(dbPool);

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      authRepository: createAuthRepository(dbPool),
      accountsRepository: createAccountsRepository(dbPool),
      strategiesRepository: createStrategiesRepository(dbPool),
      tradesRepository: createTradesRepository(dbPool),
      analyticsRepository: createAnalyticsRepository(dbPool),
      backtestsRepository: createBacktestsRepository(dbPool),
      rateLimitEnabled: false,
    });

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, 'bt_a@example.com', 'hash', 'Trader A'), ($2, 'bt_b@example.com', 'hash', 'Trader B')`,
      [userA, userB]
    );

    const server = app.listen(0);
    const headersA = { Authorization: `Bearer ${signToken(userA, 'bt_a@example.com')}` };
    const headersB = { Authorization: `Bearer ${signToken(userB, 'bt_b@example.com')}` };

    try {
      // Setup real LIVE account & strategy to verify isolation
      const accRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: headersA,
        body: {
          accountName: 'Real Live Account',
          accountType: 'LIVE',
          brokerOrFirmName: 'IC Markets',
          startingBalance: '25000',
          currency: 'USD',
        },
      });
      assert.equal(accRes.status, 201);
      const accountId = accRes.body.data.account.id;

      const stratRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/strategies',
        headers: headersA,
        body: {
          name: 'NY AM Liquidity Study',
          applicablePairs: ['XAUUSD'],
          applicableSessions: ['NY_AM'],
        },
      });
      assert.equal(stratRes.status, 201);
      const strategyId = stratRes.body.data.strategy.id;

      // 1. Create LIVE_PROP Backtest Session ($10,000, 1% risk = $100/R, linked to strategy)
      const createRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/backtests',
        headers: headersA,
        body: {
          name: 'Q3 Gold NY AM Replay',
          strategyScope: 'LIVE_PROP',
          symbol: 'XAUUSD',
          timeframe: '15m',
          strategyId,
          dateFrom: '2026-07-01',
          dateTo: '2026-09-30',
          startingBalance: 10000,
          riskPerTradePercent: 1,
          targetTrades: 50,
        },
      });
      assert.equal(createRes.status, 201);
      const sessionId = createRes.body.data.session.id;
      assert.equal(createRes.body.data.session.strategyScope, 'LIVE_PROP');
      assert.equal(createRes.body.data.session.strategyName, 'NY AM Liquidity Study');
      assert.equal(createRes.body.data.session.liveComparison.liveTradesCount, 0);

      // 1b. Create BACKTEST_ONLY experimental session & test 1-click promote-strategy
      const expRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/backtests',
        headers: headersA,
        body: {
          name: 'Asia Sweep R&D Study',
          strategyScope: 'BACKTEST_ONLY',
          customStrategyName: 'Asia Sweep Experimental v1',
          symbol: 'EURUSD',
          timeframe: '5m',
        },
      });
      assert.equal(expRes.status, 201);
      const expSessionId = expRes.body.data.session.id;
      assert.equal(expRes.body.data.session.strategyScope, 'BACKTEST_ONLY');
      assert.equal(expRes.body.data.session.customStrategyName, 'Asia Sweep Experimental v1');

      const promoteRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/backtests/${expSessionId}/promote-strategy`,
        headers: headersA,
      });
      assert.equal(promoteRes.status, 201);
      assert.equal(promoteRes.body.data.strategy.name, 'Asia Sweep Experimental v1');
      assert.equal(promoteRes.body.data.session.strategyScope, 'LIVE_PROP');
      assert.equal(promoteRes.body.data.session.strategyId, promoteRes.body.data.strategy.id);

      // 2. Log WIN trade with +2.5R -> auto-calculates +$250 simulated P&L
      const t1 = await sendRequest(server, {
        method: 'POST',
        path: `/api/backtests/${sessionId}/trades`,
        headers: headersA,
        body: {
          tradeDate: '2026-07-05',
          position: 'BUY',
          outcome: 'WIN',
          rMultiple: 2.5,
          tradingSession: 'NY_AM',
          tradeGrade: 'A',
          entryConfidence: 85,
          emotions: ['Calm', 'Focused'],
          followedRules: true,
          notes: 'Clean sweep & displacement',
        },
      });
      assert.equal(t1.status, 201);
      assert.equal(t1.body.data.trade.simulatedPnl, 250);
      assert.equal(t1.body.data.trade.entryConfidence, 85);
      assert.deepEqual(t1.body.data.trade.emotions, ['Calm', 'Focused']);
      assert.equal(t1.body.data.session.currentSimulatedBalance, 10250);
      assert.equal(t1.body.data.session.breakdown.discipline.followedRules.wins, 1);

      // 3. Log LOSS trade (positive input normalized to negative) -> -1R / -$100
      const t2 = await sendRequest(server, {
        method: 'POST',
        path: `/api/backtests/${sessionId}/trades`,
        headers: headersA,
        body: {
          tradeDate: '2026-07-06',
          position: 'SELL',
          outcome: 'LOSS',
          rMultiple: 1,
          tradingSession: 'LONDON',
          tradeGrade: 'B',
          entryConfidence: 45,
          emotions: ['FOMO'],
          followedRules: false,
        },
      });
      assert.equal(t2.status, 201);
      assert.equal(t2.body.data.trade.rMultiple, -1);
      assert.equal(t2.body.data.trade.simulatedPnl, -100);
      assert.equal(t2.body.data.session.breakdown.discipline.brokeRules.losses, 1);

      // 4. Log MISSED trade -> simulatedPnl forced to 0
      const t3 = await sendRequest(server, {
        method: 'POST',
        path: `/api/backtests/${sessionId}/trades`,
        headers: headersA,
        body: {
          tradeDate: '2026-07-07',
          position: 'BUY',
          outcome: 'MISSED',
          rMultiple: 4,
          simulatedPnl: 400,
          tradingSession: 'NY_AM',
        },
      });
      assert.equal(t3.status, 201);
      assert.equal(t3.body.data.trade.rMultiple, 0);
      assert.equal(t3.body.data.trade.simulatedPnl, 0);
      assert.equal(t3.body.data.session.totalTrades, 2);
      assert.equal(t3.body.data.session.missed, 1);
      assert.equal(t3.body.data.session.totalR, 1.5);
      assert.equal(t3.body.data.session.profitFactor, 2.5);

      // 5. GET /api/backtests list includes both sessions & sparkline equityPoints
      const listRes = await sendRequest(server, {
        method: 'GET',
        path: '/api/backtests',
        headers: headersA,
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.data.sessions.length, 2);
      const listedGold = listRes.body.data.sessions.find((s) => s.id === sessionId);
      assert.equal(listedGold.equityPoints.length, 3);

      const getGold = await sendRequest(server, {
        method: 'GET',
        path: `/api/backtests/${sessionId}`,
        headers: headersA,
      });
      assert.equal(getGold.status, 200);
      assert.equal(getGold.body.data.session.matrices.byDirection.LONG.wins, 1);
      assert.equal(getGold.body.data.session.matrices.outcomeDistribution.totalLogged, 3);

      // 6. Cross-user isolation: User B gets 404
      const crossGet = await sendRequest(server, {
        method: 'GET',
        path: `/api/backtests/${sessionId}`,
        headers: headersB,
      });
      assert.equal(crossGet.status, 404);

      const crossTrade = await sendRequest(server, {
        method: 'POST',
        path: `/api/backtests/${sessionId}/trades`,
        headers: headersB,
        body: { position: 'BUY', outcome: 'WIN', rMultiple: 2 },
      });
      assert.equal(crossTrade.status, 404);

      // 7. Live accounts & dashboard analytics remain completely untouched
      const accCheck = await sendRequest(server, {
        method: 'GET',
        path: `/api/accounts/${accountId}`,
        headers: headersA,
      });
      assert.equal(accCheck.status, 200);
      assert.equal(Number(accCheck.body.data.account.currentBalance), 25000);

      const analyticsCheck = await sendRequest(server, {
        method: 'GET',
        path: `/api/analytics/dashboard?accountId=${accountId}`,
        headers: headersA,
      });
      assert.equal(analyticsCheck.status, 200);
      assert.equal(analyticsCheck.body.data.totalTrades, 0);
      assert.equal(Number(analyticsCheck.body.data.netProfitLoss), 0);

      // 8. Delete session cleanly
      const delRes = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/backtests/${sessionId}`,
        headers: headersA,
      });
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.data.deleted, true);
    } finally {
      server.close();
      await dbPool.end();
    }
  });
});
