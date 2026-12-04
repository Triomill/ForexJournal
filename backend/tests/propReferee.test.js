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
import { computePhaseRefereeDecision } from '../src/modules/accounts/propReferee.service.js';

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
  return jwt.sign({ email: 'referee@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Prop Firm Referee Engine — Unit Decision Tests', () => {
  it('breaches Daily Drawdown with exact failure reason', () => {
    const state = {
      account_id: crypto.randomUUID(),
      name: 'FTMO 10k',
      account_type: 'PROP_CHALLENGE',
      account_status: 'ACTIVE',
      starting_balance: '10000.0000',
      current_phase: 'PHASE_1',
      reset_cycle: 1,
      drawdown_type: 'STATIC',
      daily_drawdown_limit_amount: '500.0000',
      max_overall_drawdown_amount: '1000.0000',
      phase1_target_amount: '1000.0000',
      phase2_target_amount: '500.0000',
      phase_history: [],
    };
    const trades = [
      { id: '1', trade_date: '2026-11-30', status: 'CLOSED', outcome: 'LOSS', net_result: '-300.0000' },
      { id: '2', trade_date: '2026-11-30', status: 'CLOSED', outcome: 'LOSS', net_result: '-220.0000' },
    ];

    const decision = computePhaseRefereeDecision({ state, phaseTrades: trades });
    assert.equal(decision.outcome, 'BREACHED');
    assert.equal(decision.accountUpdate.accountStatus, 'FAILED');
    assert.equal(
      decision.accountUpdate.failureReason,
      'Daily Drawdown Breached (-$520.00 / -$500.00 limit on 2026-11-30)'
    );
  });

  it('breaches Trailing Max Drawdown (EOD_TRAILING & INTRADAY_TRAILING)', () => {
    const baseState = {
      account_id: crypto.randomUUID(),
      name: 'Apex 50k',
      account_type: 'PROP_CHALLENGE',
      account_status: 'ACTIVE',
      starting_balance: '50000.0000',
      current_phase: 'PHASE_1',
      reset_cycle: 1,
      drawdown_type: 'EOD_TRAILING',
      daily_drawdown_limit_amount: null,
      max_overall_drawdown_amount: '2500.0000',
      phase1_target_amount: '3000.0000',
      phase2_target_amount: '0',
      phase_history: [],
    };
    // Day 1: +$2,000 (EOD Peak = $52,000), Day 2: -$2,500 (Drop from $52k HWM = $2,500 >= $2,500 limit)
    const eodTrades = [
      { id: '1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '2000.0000' },
      { id: '2', trade_date: '2026-11-29', status: 'CLOSED', outcome: 'LOSS', net_result: '-2500.0000' },
    ];
    const eodDecision = computePhaseRefereeDecision({ state: baseState, phaseTrades: eodTrades });
    assert.equal(eodDecision.outcome, 'BREACHED');
    assert.match(eodDecision.accountUpdate.failureReason, /^Trailing Max Drawdown Breached/);

    // Intraday trailing: Trade 1 +$1,000 (HWM $51,000), Trade 2 -$2,500 same day -> breached
    const intradayDecision = computePhaseRefereeDecision({
      state: { ...baseState, drawdown_type: 'INTRADAY_TRAILING' },
      phaseTrades: [
        { id: '1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '1000.0000' },
        { id: '2', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'LOSS', net_result: '-2500.0000' },
      ],
    });
    assert.equal(intradayDecision.outcome, 'BREACHED');
    assert.match(intradayDecision.accountUpdate.failureReason, /^Trailing Max Drawdown Breached/);
  });

  it('enforces consistency rule and min trading days before promoting', () => {
    const state = {
      account_id: crypto.randomUUID(),
      name: 'Topstep 50k',
      account_type: 'PROP_CHALLENGE',
      account_status: 'ACTIVE',
      starting_balance: '50000.0000',
      current_phase: 'PHASE_1',
      reset_cycle: 1,
      drawdown_type: 'EOD_TRAILING',
      consistency_rule_percent: '50.00',
      min_trading_days: 2,
      daily_drawdown_limit_amount: '1000.0000',
      max_overall_drawdown_amount: '2000.0000',
      phase1_target_amount: '3000.0000',
      phase2_target_amount: '0',
      phase_history: [],
    };

    // Hit $3,000 in 1 day -> blocked by both min_trading_days (1 < 2) and consistency (100% > 50%)
    const oneDay = computePhaseRefereeDecision({
      state,
      phaseTrades: [
        { id: '1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '3000.0000' },
      ],
    });
    assert.equal(oneDay.outcome, 'NO_CHANGE');

    // Day 1: +$2,000, Day 2: +$1,100 (Total $3,100, best day = 2000/3100 = 64.5% > 50%) -> still blocked by consistency
    const skewedTwoDays = computePhaseRefereeDecision({
      state,
      phaseTrades: [
        { id: '1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '2000.0000' },
        { id: '2', trade_date: '2026-11-29', status: 'CLOSED', outcome: 'WIN', net_result: '1100.0000' },
      ],
    });
    assert.equal(skewedTwoDays.outcome, 'NO_CHANGE');

    // Day 3: +$1,000 (Total $4,100, best day = 2000/4100 = 48.78% <= 50%) -> graduates 1-step to FUNDED!
    const compliant = computePhaseRefereeDecision({
      state,
      phaseTrades: [
        { id: '1', trade_date: '2026-11-28', status: 'CLOSED', outcome: 'WIN', net_result: '2000.0000' },
        { id: '2', trade_date: '2026-11-29', status: 'CLOSED', outcome: 'WIN', net_result: '1100.0000' },
        { id: '3', trade_date: '2026-11-30', status: 'CLOSED', outcome: 'WIN', net_result: '1000.0000' },
      ],
    });
    assert.equal(compliant.outcome, 'GRADUATED_TO_FUNDED');
    assert.equal(compliant.accountUpdate.accountType, 'PROP_FUNDED');
    assert.equal(compliant.accountUpdate.currentPhase, 'FUNDED');
    assert.equal(compliant.achievements.length, 1);
    assert.equal(compliant.achievements[0].category, 'FUNDED_EARNED');
    assert.equal(compliant.achievements[0].amount, '4100.00');
  });
});

describe('Prop Firm Lifecycle End-to-End Integration (PGlite)', () => {
  it('runs Phase 1 -> Phase 2 -> Funded graduation, phase balance isolation, and Daily DD breach + Reset Challenge', async () => {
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
      rateLimitEnabled: false,
    });

    const userId = crypto.randomUUID();
    await dbPool.query(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, 'referee@example.com', 'hash', 'Prop Referee Trader')`,
      [userId]
    );

    const server = app.listen(0);
    const token = signToken(userId);
    const authHeaders = { Authorization: `Bearer ${token}` };

    try {
      // 1. Create a 2-Step Challenge ($10,000, Phase 1 Target $1,000, Phase 2 Target $500, Daily DD $500, Max DD $1,000, 2 min days)
      const createAccRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: authHeaders,
        body: {
          accountName: 'FTMO 10k 2-Step',
          accountType: 'PROP_CHALLENGE',
          brokerOrFirmName: 'FTMO',
          startingBalance: '10000',
          currency: 'USD',
          propFirmRules: {
            propFirmName: 'FTMO',
            challengeType: '2-STEP',
            evaluationStage: 'EVALUATION',
            drawdownType: 'STATIC',
            phase1TargetAmount: '1000',
            phase2TargetAmount: '500',
            profitTargetAmount: '1000',
            dailyDrawdownLimitAmount: '500',
            maxOverallDrawdownAmount: '1000',
            minTradingDays: 2,
          },
        },
      });
      assert.equal(createAccRes.status, 201);
      const accountId = createAccRes.body.data.account.id;
      assert.equal(createAccRes.body.data.account.propFirmRules.currentPhase, 'PHASE_1');

      // 2. Log Phase 1 Trade 1 (+$600)
      const t1Res = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeaders,
        body: {
          accountId,
          tradeDate: '2026-11-25',
          pair: 'EUR/USD',
          position: 'BUY',
          status: 'CLOSED',
          outcome: 'WIN',
          netResult: '600',
        },
      });
      assert.equal(t1Res.status, 201);
      assert.equal(t1Res.body.data.trade.accountPhase, 'PHASE_1');

      // 3. Log Phase 1 Trade 2 (+$450 on day 2) -> Phase 1 PASSES and promotes to Phase 2!
      const t2Res = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeaders,
        body: {
          accountId,
          tradeDate: '2026-11-26',
          pair: 'XAU/USD',
          position: 'BUY',
          status: 'CLOSED',
          outcome: 'WIN',
          netResult: '450',
        },
      });
      assert.equal(t2Res.status, 201);

      // Verify account is now in PHASE_2 with a fresh $10,000.00 balance & $0.00 Phase 2 P/L!
      const accAfterP1 = await sendRequest(server, {
        path: `/api/accounts/${accountId}`,
        headers: authHeaders,
      });
      assert.equal(accAfterP1.status, 200);
      assert.equal(accAfterP1.body.data.account.currentBalance, '10000.00');
      assert.equal(accAfterP1.body.data.account.netProfitLoss, '0.00');
      assert.equal(accAfterP1.body.data.account.propFirmRules.currentPhase, 'PHASE_2');
      assert.equal(accAfterP1.body.data.account.propFirmRules.evaluationStage, 'PHASE_2');
      assert.equal(accAfterP1.body.data.account.propFirmRules.profitTargetAmount, '500.00');
      assert.equal(accAfterP1.body.data.account.propFirmRules.phaseHistory.length, 1);
      assert.equal(accAfterP1.body.data.account.propFirmRules.phaseHistory[0].phase, 'PHASE_1');

      // 4. Log Phase 2 trades across 2 days (+$300, +$250) -> Phase 2 PASSES and graduates to FUNDED!
      const t3Res = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeaders,
        body: {
          accountId,
          tradeDate: '2026-11-27',
          pair: 'GBP/USD',
          position: 'SELL',
          status: 'CLOSED',
          outcome: 'WIN',
          netResult: '300',
        },
      });
      assert.equal(t3Res.status, 201);
      assert.equal(t3Res.body.data.trade.accountPhase, 'PHASE_2');

      const t4Res = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeaders,
        body: {
          accountId,
          tradeDate: '2026-11-28',
          pair: 'USD/JPY',
          position: 'BUY',
          status: 'CLOSED',
          outcome: 'WIN',
          netResult: '250',
        },
      });
      assert.equal(t4Res.status, 201);

      const accFunded = await sendRequest(server, {
        path: `/api/accounts/${accountId}`,
        headers: authHeaders,
      });
      assert.equal(accFunded.body.data.account.accountType, 'PROP_FUNDED');
      assert.equal(accFunded.body.data.account.status, 'ACTIVE');
      assert.equal(accFunded.body.data.account.currentBalance, '10000.00');
      assert.equal(accFunded.body.data.account.netProfitLoss, '0.00');
      assert.equal(accFunded.body.data.account.propFirmRules.currentPhase, 'FUNDED');
      assert.equal(accFunded.body.data.account.propFirmRules.profitTargetAmount, null);
      assert.equal(accFunded.body.data.account.propFirmRules.phaseHistory.length, 2);

      // Verify Achievements were auto-recorded
      const achRes = await sendRequest(server, {
        path: '/api/achievements',
        headers: authHeaders,
      });
      assert.equal(achRes.status, 200);
      assert.equal(achRes.body.data.achievements.length, 2);

      // Verify all 4 trades remain preserved in journal
      const tradesRes = await sendRequest(server, {
        path: `/api/trades?accountId=${accountId}`,
        headers: authHeaders,
      });
      assert.equal(tradesRes.status, 200);
      assert.equal(tradesRes.body.data.trades.length, 4);

      // 5. Log a -$520 Daily DD breach in Funded stage -> account status becomes FAILED
      const breachTradeRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeaders,
        body: {
          accountId,
          tradeDate: '2026-11-30',
          pair: 'NAS100',
          position: 'SELL',
          status: 'CLOSED',
          outcome: 'LOSS',
          netResult: '-520',
        },
      });
      assert.equal(breachTradeRes.status, 201);
      assert.equal(breachTradeRes.body.data.trade.accountPhase, 'FUNDED');

      const accFailed = await sendRequest(server, {
        path: `/api/accounts/${accountId}`,
        headers: authHeaders,
      });
      assert.equal(accFailed.body.data.account.status, 'FAILED');
      assert.equal(
        accFailed.body.data.account.propFirmRules.failureReason,
        'Daily Drawdown Breached (-$520.00 / -$500.00 limit on 2026-11-30)'
      );

      // 6. Reset Challenge -> reset_cycle increments to 2, status ACTIVE, current_phase PHASE_1, balance $10,000.00
      const resetRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/accounts/${accountId}/reset-challenge`,
        headers: authHeaders,
      });
      assert.equal(resetRes.status, 200);
      assert.equal(resetRes.body.data.account.status, 'ACTIVE');
      assert.equal(resetRes.body.data.account.accountType, 'PROP_CHALLENGE');
      assert.equal(resetRes.body.data.account.currentBalance, '10000.00');
      assert.equal(resetRes.body.data.account.netProfitLoss, '0.00');
      assert.equal(resetRes.body.data.account.propFirmRules.currentPhase, 'PHASE_1');
      assert.equal(resetRes.body.data.account.propFirmRules.resetCycle, 2);
      assert.equal(resetRes.body.data.account.propFirmRules.failureReason, null);
      assert.equal(resetRes.body.data.account.propFirmRules.profitTargetAmount, '1000.00');

      // All 5 historical trades remain safely preserved in the trade journal & dashboard analytics
      const tradesAfterReset = await sendRequest(server, {
        path: `/api/trades?accountId=${accountId}`,
        headers: authHeaders,
      });
      assert.equal(tradesAfterReset.body.data.trades.length, 5);

      const dashAfterReset = await sendRequest(server, {
        path: '/api/analytics/dashboard',
        headers: authHeaders,
      });
      assert.equal(dashAfterReset.status, 200);
      // Passed & reset phase P/L is completely reset and excluded from active analytics & balance
      assert.equal(dashAfterReset.body.data.totalClosedTrades, 0);
      assert.equal(dashAfterReset.body.data.totalActiveTrades, 0);
      assert.equal(dashAfterReset.body.data.netProfitLoss, '0.00');
      assert.equal(dashAfterReset.body.data.totalJournaledTrades, 5);
      assert.equal(resetRes.body.data.account.netProfitLoss, '0.00');
      assert.equal(resetRes.body.data.account.currentBalance, '10000.00');
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await dbPool.end();
    }
  });
});
