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
import { createPropLedgerRepository } from '../src/modules/propFirms/propLedger.repository.js';
import { createLiveAccountsRepository } from '../src/modules/liveAccounts/liveAccounts.repository.js';
import {
  computeBrokerFees,
  computeGoalProgress,
  computeTimelineAndTwr,
  evaluatePersonalAccount,
} from '../src/modules/liveAccounts/liveAccounts.calculator.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function signToken(userId, email = 'live@example.com') {
  return jwt.sign({ email, role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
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

describe('Personal Capital Command Center — Calculator Unit Tests', () => {
  it('computes TWR Gain % unaffected by mid-way deposits, HWM DD & Recovery Gain %, and Broker Fee Drag', () => {
    // Start $10,000 -> Trade 1 +$1,000 (+10%) -> Deposit +$10,000 (equity $21,000) -> Trade 2 -$2,100 (-10%)
    // True TWR = (1.10 * 0.90) - 1 = -1.00%
    const timeline = computeTimelineAndTwr({
      startingBalance: '10000.00',
      closedTrades: [
        { id: 't1', trade_date: '2026-11-01', status: 'CLOSED', outcome: 'WIN', net_result: '1000.00', commission: '15.00', swap: '5.00' },
        { id: 't2', trade_date: '2026-11-03', status: 'CLOSED', outcome: 'LOSS', net_result: '-2100.00', commission: '20.00', swap: '10.00' },
      ],
      cashflows: [
        { id: 'cf1', flow_type: 'DEPOSIT', amount: '10000.00', flow_date: '2026-11-02' },
      ],
    });

    assert.equal(timeline.timeWeightedReturnPercent, -1);
    assert.equal(timeline.highWaterMark, 21000);
    assert.equal(timeline.currentDrawdownAmount, 2100);
    assert.equal(timeline.currentDrawdownPercent, 10); // 2100 / 21000
    assert.equal(timeline.requiredRecoveryGainPercent, 11.11); // 0.10 / 0.90 * 100

    const fees = computeBrokerFees(
      [
        { status: 'CLOSED', outcome: 'WIN', commission: '-15.00', swap: '-5.00' },
        { status: 'CLOSED', outcome: 'LOSS', commission: '20.00', swap: '10.00' },
      ],
      '450.00'
    );
    assert.equal(fees.totalCommission, 35);
    assert.equal(fees.totalSwap, 15);
    assert.equal(fees.totalFees, 50);
    assert.equal(fees.grossTradingPnl, 500);
    assert.equal(fees.feeDragPercent, 10); // 50 / 500
  });

  it('computes House Money recovery, Live Risk Guardrails, 1R Sizing, and Goal Progress milestones', () => {
    const row = {
      account_id: 'acc-1',
      account_name: 'IC Markets Live',
      account_type: 'LIVE',
      account_status: 'ACTIVE',
      broker_or_firm: 'IC Markets',
      starting_balance: '10000.0000',
      target_balance: '20000.0000',
      currency: 'USD',
      risk_settings_id: 'rs-1',
      max_risk_per_trade_percent: '1.000',
      max_daily_loss_amount: '500.0000',
      max_weekly_loss_amount: '1000.0000',
      max_overall_drawdown_amount: '2000.0000',
      max_trades_per_day: 3,
      max_consecutive_losses: 2,
    };

    const trades = [
      { id: 't1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '3000.00', r_multiple: '3.0', commission: '12.00', swap: '0' },
      { id: 't2', trade_date: '2026-11-30', status: 'CLOSED', outcome: 'LOSS', net_result: '-420.00', r_multiple: '-1.0', commission: '8.00', swap: '2.00' },
    ];
    const cashflows = [
      { id: 'cf1', account_id: 'acc-1', flow_type: 'WITHDRAWAL', amount: '10500.00', flow_date: '2026-11-29', method: 'Bank Transfer' },
    ];

    const res = evaluatePersonalAccount(row, trades, cashflows, '2026-11-30');
    assert.equal(res.netProfitLoss, '2580.00'); // pure trading P/L untouched by withdrawal
    assert.equal(res.currentBalance, '2080.00'); // 10000 - 10500 + 2580
    assert.equal(res.cashflowsSummary.isHouseMoney, true);
    assert.equal(res.cashflowsSummary.principalRecoveryPercent, 105);
    assert.equal(res.drawdownAndHealth.healthStatus, 'CAUTION'); // dailyLoss 420 / 500 = 84% >= 80%
    assert.equal(res.drawdownAndHealth.riskGuardrails.dailyLoss.status, 'CAUTION');
    assert.equal(res.drawdownAndHealth.positionSizing.oneRDollarRisk, 20.8);

    const gt = computeGoalProgress({
      targetBalanceRaw: '20000',
      startingBalanceNum: 10000,
      currentBalanceNum: 15000,
      expectancyDollar: 250,
      totalClosedTrades: 20,
    });
    assert.deepEqual(gt.milestones, [25, 50, 75, 100]);
    assert.equal(gt.progressPercent, 50);
    assert.equal(gt.amountRemaining, 5000);
    assert.equal(gt.estimatedTradesToGoal, 20);
  });
});

describe('Personal Capital Command Center API (/api/live-accounts & /api/v1/live-accounts)', () => {
  it('supports cashflows CRUD, pure trading P/L isolation, BR-012 multi-currency separation, goal PATCH, and ownership isolation', async () => {
    const dbPool = createPglitePool(undefined);
    await initializeDatabase(dbPool);

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      authRepository: createAuthRepository(dbPool),
      accountsRepository: createAccountsRepository(dbPool),
      tradesRepository: createTradesRepository(dbPool),
      analyticsRepository: createAnalyticsRepository(dbPool),
      propLedgerRepository: createPropLedgerRepository(dbPool),
      liveAccountsRepository: createLiveAccountsRepository(dbPool),
      rateLimitEnabled: false,
    });

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, 'live-a@example.com', 'hash', 'Trader A'),
              ($2, 'live-b@example.com', 'hash', 'Trader B')`,
      [userA, userB]
    );

    const server = app.listen(0);
    const headersA = { Authorization: `Bearer ${signToken(userA, 'live-a@example.com')}` };
    const headersB = { Authorization: `Bearer ${signToken(userB, 'live-b@example.com')}` };

    try {
      // 1. Create USD Live Account, USD Demo Account, and Prop Account
      const liveUsdRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: headersA,
        body: {
          accountName: 'IC Markets USD',
          accountType: 'LIVE',
          brokerOrFirmName: 'IC Markets',
          startingBalance: '10000',
          currency: 'USD',
          riskSettings: { maxRiskPerTradePercent: '1.0', maxDailyLossAmount: '500' },
        },
      });
      assert.equal(liveUsdRes.status, 201);
      const liveUsdId = liveUsdRes.body.data.account.id;

      const demoUsdRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: headersA,
        body: {
          accountName: 'Pepperstone Demo',
          accountType: 'DEMO',
          brokerOrFirmName: 'Pepperstone',
          startingBalance: '25000',
          currency: 'USD',
        },
      });
      assert.equal(demoUsdRes.status, 201);
      const demoUsdId = demoUsdRes.body.data.account.id;

      const propRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: headersA,
        body: {
          accountName: 'FTMO 100k',
          accountType: 'PROP_CHALLENGE',
          brokerOrFirmName: 'FTMO',
          startingBalance: '100000',
          currency: 'USD',
        },
      });
      assert.equal(propRes.status, 201);
      const propId = propRes.body.data.account.id;

      // 2. Log trades on Live (+1200, comm 20, swap 5) and Demo (+500)
      const tLive = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: headersA,
        body: {
          accountId: liveUsdId,
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          status: 'CLOSED',
          netResult: '1200',
          rMultiple: 2.4,
          commission: '20',
          swap: '5',
          psychology: { planCompliance: true },
        },
      });
      assert.equal(tLive.status, 201);

      const tDemo = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: headersA,
        body: {
          accountId: demoUsdId,
          tradeDate: '2026-11-29',
          pair: 'XAU/USD',
          position: 'SELL',
          status: 'CLOSED',
          netResult: '500',
          rMultiple: 1.5,
          psychology: { planCompliance: true },
        },
      });
      assert.equal(tDemo.status, 201);

      // 3. Log DEPOSIT (+2000), WITHDRAWAL (-1500), ADJUSTMENT (-50)
      const depRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/live-accounts/${liveUsdId}/cashflows`,
        headers: headersA,
        body: {
          flowType: 'DEPOSIT',
          amount: '2000',
          flowDate: '2026-11-29',
          method: 'Bank Transfer',
          notes: 'Top up',
        },
      });
      assert.equal(depRes.status, 201);
      const depId = depRes.body.data.cashflow.id;

      const wdrRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/live-accounts/${liveUsdId}/cashflows`,
        headers: headersA,
        body: {
          flowType: 'WITHDRAWAL',
          amount: '1500',
          flowDate: '2026-11-30',
          method: 'USDT / Crypto',
        },
      });
      assert.equal(wdrRes.status, 201);

      const adjRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/live-accounts/${liveUsdId}/cashflows`,
        headers: headersA,
        body: {
          flowType: 'ADJUSTMENT',
          amount: '-50',
          flowDate: '2026-11-30',
          method: 'Other',
          notes: 'VPS fee',
        },
      });
      assert.equal(adjRes.status, 201);
      const adjId = adjRes.body.data.cashflow.id;

      // Reject Prop account on liveAccounts endpoints
      const propReject = await sendRequest(server, {
        method: 'POST',
        path: `/api/live-accounts/${propId}/cashflows`,
        headers: headersA,
        body: { flowType: 'DEPOSIT', amount: '500', flowDate: '2026-11-30' },
      });
      assert.equal(propReject.status, 404);

      // Verify Pure Trading P/L Isolation & Balance sync in both /live-accounts and /accounts
      // Balance = 10000 + 2000 - 1500 - 50 + 1200 = 11650.00; Pure Trading P/L = 1200.00
      assert.equal(adjRes.body.data.account.currentBalance, '11650.00');
      assert.equal(adjRes.body.data.account.netProfitLoss, '1200.00');

      const accSyncCheck = await sendRequest(server, {
        method: 'GET',
        path: `/api/accounts/${liveUsdId}`,
        headers: headersA,
      });
      assert.equal(accSyncCheck.status, 200);
      assert.equal(accSyncCheck.body.data.account.currentBalance, '11650.00');
      assert.equal(accSyncCheck.body.data.account.netProfitLoss, '1200.00');
      assert.equal(accSyncCheck.body.data.account.totalDeposits, '2000.00');
      assert.equal(accSyncCheck.body.data.account.totalWithdrawals, '1500.00');

      // 4. PATCH /api/live-accounts/:id/goal
      const goalRes = await sendRequest(server, {
        method: 'PATCH',
        path: `/api/live-accounts/${liveUsdId}/goal`,
        headers: headersA,
        body: { targetBalance: '20000' },
      });
      assert.equal(goalRes.status, 200);
      assert.equal(goalRes.body.data.goalProgress.targetBalance, 20000);
      assert.equal(goalRes.body.data.goalProgress.amountRemaining, 8350);
      assert.equal(goalRes.body.data.goalProgress.estimatedTradesToGoal, 7); // ceil(8350 / 1200)

      // 5. GET /api/v1/live-accounts/command-center & Cockpit
      const ccRes = await sendRequest(server, {
        method: 'GET',
        path: '/api/v1/live-accounts/command-center?scope=ALL_PERSONAL',
        headers: headersA,
      });
      assert.equal(ccRes.status, 200);
      assert.equal(ccRes.body.data.currencyConflict, false);
      assert.equal(ccRes.body.data.accounts.length, 2);
      assert.equal(ccRes.body.data.summary.combinedNetTradingPnl, 1700);
      assert.equal(ccRes.body.data.summary.brokerFees.totalFees, 25);
      assert.equal(ccRes.body.data.demoVsLiveComparison.hasBoth, true);
      assert.equal(ccRes.body.data.demoVsLiveComparison.live.closedTrades, 1);
      assert.equal(ccRes.body.data.demoVsLiveComparison.demo.closedTrades, 1);

      const cockpitRes = await sendRequest(server, {
        method: 'GET',
        path: `/api/live-accounts/${liveUsdId}/cockpit`,
        headers: headersA,
      });
      assert.equal(cockpitRes.status, 200);
      assert.equal(cockpitRes.body.data.cashflows.length, 3);
      assert.ok(cockpitRes.body.data.equityVsDepositsSeries.length >= 4);
      assert.ok(cockpitRes.body.data.monthlyHeatmap.length >= 1);
      assert.equal(cockpitRes.body.data.simulatorDefaults.currentBalance, 11650);

      // 6. Cross-user isolation (User B gets 404)
      const crossCockpit = await sendRequest(server, {
        method: 'GET',
        path: `/api/live-accounts/${liveUsdId}/cockpit`,
        headers: headersB,
      });
      assert.equal(crossCockpit.status, 404);

      const crossDel = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/live-accounts/cashflows/${depId}`,
        headers: headersB,
      });
      assert.equal(crossDel.status, 404);

      // 7. BR-012 Multi-Currency Conflict detection across EUR + USD personal accounts
      const liveEurRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: headersA,
        body: {
          accountName: 'IC Markets EUR',
          accountType: 'LIVE',
          brokerOrFirmName: 'IC Markets',
          startingBalance: '5000',
          currency: 'EUR',
        },
      });
      assert.equal(liveEurRes.status, 201);

      const conflictRes = await sendRequest(server, {
        method: 'GET',
        path: '/api/live-accounts/command-center?scope=LIVE',
        headers: headersA,
      });
      assert.equal(conflictRes.status, 200);
      assert.equal(conflictRes.body.data.currencyConflict, true);
      assert.equal(conflictRes.body.data.summary.combinedCurrentBalance, null);
      assert.ok(conflictRes.body.data.byCurrency.USD);
      assert.ok(conflictRes.body.data.byCurrency.EUR);

      // 8. Clear goal & delete cashflow
      const clearGoal = await sendRequest(server, {
        method: 'PATCH',
        path: `/api/live-accounts/${liveUsdId}/goal`,
        headers: headersA,
        body: { targetBalance: null },
      });
      assert.equal(clearGoal.status, 200);
      assert.equal(clearGoal.body.data.goalProgress, null);

      const delAdj = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/live-accounts/cashflows/${adjId}`,
        headers: headersA,
      });
      assert.equal(delAdj.status, 200);
      assert.equal(delAdj.body.data.account.currentBalance, '11700.00');
    } finally {
      server.close();
      await dbPool.end();
    }
  });
});
