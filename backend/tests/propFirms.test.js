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
import { createPropLedgerRepository } from '../src/modules/propFirms/propLedger.repository.js';
import { createAchievementsRepository } from '../src/modules/achievements/achievements.repository.js';
import {
  buildCommandCenterSummary,
  evaluatePropFirmProgress,
} from '../src/modules/propFirms/propFirms.service.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function createInMemoryPropAnalyticsRepository({ evaluations, trades }) {
  return {
    async findAccountsByUser() {
      return [];
    },
    async findTradesForAnalytics(userId, filters = {}) {
      return trades.filter(
        (t) =>
          t.user_id === userId &&
          (!filters.accountIds || filters.accountIds.includes(t.account_id))
      );
    },
    async findRiskSettingsByAccount() {
      return null;
    },
    async findJournalsByMonth() {
      return [];
    },
    async findPropFirmEvaluations(userId, accountId = null) {
      return evaluations.filter(
        (e) => e.user_id === userId && (!accountId || e.account_id === accountId)
      );
    },
  };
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

function signToken(userId) {
  return jwt.sign({ email: 'trader@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Prop Firm Evaluation Tracking (/api/prop-firms)', () => {
  it('calculates profit target progress, trading days, drawdown remaining, and ownership isolation (FR-011)', async () => {
    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const challengeAccId = crypto.randomUUID();

    const evaluations = [
      {
        user_id: userA,
        account_id: challengeAccId,
        account_name: 'FTMO 100K Phase 1',
        account_type: 'PROP_CHALLENGE',
        broker_or_firm: 'FTMO',
        starting_balance: '100000.0000',
        currency: 'USD',
        account_status: 'ACTIVE',
        rules_id: crypto.randomUUID(),
        prop_firm_name: 'FTMO',
        challenge_type: '2-Step',
        evaluation_stage: 'EVALUATION',
        profit_target_amount: null,
        profit_target_percent: '10.000', // 10% of 100,000 = 10,000.00
        daily_drawdown_limit_amount: '5000.0000',
        daily_drawdown_limit_percent: null,
        max_overall_drawdown_amount: '10000.0000',
        max_overall_drawdown_percent: null,
        drawdown_basis: 'BALANCE',
        min_trading_days: 4,
        max_trading_days: 30,
        started_at: '2026-11-01',
        ended_at: null,
      },
    ];

    const trades = [
      {
        id: crypto.randomUUID(),
        user_id: userA,
        account_id: challengeAccId,
        trade_date: '2026-11-02',
        pair: 'EUR/USD',
        status: 'CLOSED',
        net_result: '4000.0000',
      },
      {
        id: crypto.randomUUID(),
        user_id: userA,
        account_id: challengeAccId,
        trade_date: '2026-11-03',
        pair: 'GBP/USD',
        status: 'CLOSED',
        net_result: '-1000.0000',
      },
      {
        id: crypto.randomUUID(),
        user_id: userA,
        account_id: challengeAccId,
        trade_date: '2026-11-04',
        pair: 'USD/JPY',
        status: 'CLOSED',
        net_result: '2000.0000',
      },
    ];

    const repo = createInMemoryPropAnalyticsRepository({ evaluations, trades });
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      analyticsRepository: repo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);
    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    try {
      const listRes = await sendRequest(server, {
        path: '/api/prop-firms/evaluations',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.data.evaluations.length, 1);

      const ev = listRes.body.data.evaluations[0];
      assert.equal(ev.currentBalance, '105000.00');
      assert.equal(ev.netProfitLoss, '5000.00');
      assert.equal(ev.rules.profitTargetAmount, '10000.00');
      assert.equal(ev.progress.profitTargetProgressPercent, '50.00');
      assert.equal(ev.progress.remainingToProfitTarget, '5000.00');
      assert.equal(ev.progress.tradingDaysCompleted, 3);
      assert.equal(ev.progress.remainingMinTradingDays, 1);
      assert.equal(ev.progress.maxOverallDrawdownRecorded, '1000.00');
      assert.equal(ev.progress.overallDrawdownRemaining, '9000.00');
      assert.equal(ev.progress.ruleComplianceStatus, 'ON_TRACK');

      // Also verify /api/analytics/prop-firm endpoint returns the same evaluation + aliases
      const analyticsPropRes = await sendRequest(server, {
        path: `/api/analytics/prop-firm?accountId=${challengeAccId}`,
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(analyticsPropRes.status, 200);
      assert.equal(analyticsPropRes.body.data.evaluations[0].profitTargetProgress, '50.00');
      assert.equal(analyticsPropRes.body.data.evaluations[0].evaluationStage, 'EVALUATION');
      assert.equal(analyticsPropRes.body.data.evaluations[0].minTradingDaysRemaining, 1);

      // User B cannot view User A's prop firm evaluation
      const crossRes = await sendRequest(server, {
        path: `/api/v1/prop-firms/evaluations/${challengeAccId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(crossRes.status, 404);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('computes EOD trailing drawdown headroom, live consistency dilution math, and Command Center ROI summary', () => {
    const row = {
      account_id: 'acc-1',
      account_name: 'Apex 50K PA',
      account_type: 'PROP_FUNDED',
      account_status: 'ACTIVE',
      currency: 'USD',
      current_phase: 'FUNDED',
      reset_cycle: 1,
      starting_balance: '50000.0000',
      rules_id: 'rule-1',
      prop_firm_name: 'Apex Trader Funding',
      evaluation_stage: 'FUNDED',
      drawdown_type: 'EOD_TRAILING',
      consistency_rule_percent: '30.00',
      account_fee_amount: '167.0000',
      profit_split_percent: '90.00',
      daily_drawdown_limit_amount: null,
      max_overall_drawdown_amount: '2500.0000',
      drawdown_basis: 'EQUITY',
    };

    const trades = [
      {
        id: 't1',
        trade_date: '2026-11-25',
        pair: 'MNQ',
        status: 'CLOSED',
        outcome: 'WIN',
        net_result: '2400.00',
        account_phase: 'FUNDED',
        reset_cycle: 1,
      },
      {
        id: 't2',
        trade_date: '2026-11-26',
        pair: 'MNQ',
        status: 'CLOSED',
        outcome: 'WIN',
        net_result: '600.00',
        account_phase: 'FUNDED',
        reset_cycle: 1,
      },
    ];

    const payouts = [
      {
        id: 'po1',
        account_id: 'acc-1',
        account_name: 'Apex 50K PA',
        prop_firm_name: 'Apex Trader Funding',
        currency: 'USD',
        gross_amount: '2000.00',
        profit_split_percent: '90.00',
        net_payout_amount: '1800.00',
        fee_refund_amount: '100.00',
        payout_date: '2026-11-27',
        payout_method: 'Rise / Bank',
        status: 'RECEIVED',
        notes: 'First PA payout',
      },
    ];

    const expenses = [
      {
        id: 'ex1',
        account_id: 'acc-1',
        firm_name: 'Apex Trader Funding',
        expense_type: 'ACTIVATION_FEE',
        amount: '140.00',
        expense_date: '2026-11-24',
        notes: 'PA activation',
      },
    ];

    const ev = evaluatePropFirmProgress(row, trades, '2026-11-27', payouts, expenses);
    // EOD HWM reached $53,000 -> trailing floor = 53,000 - 2,500 = 50,500 -> headroom = 2,500
    assert.equal(ev.progress.highWaterMarkBalance, '53000.00');
    assert.equal(ev.maxDdFloorBalance, 50500);
    assert.equal(ev.maxDdRoomLeft, 2500);

    // Funded balance deducts gross payout withdrawn ($53,000 - $2,000 = $51,000.00)
    assert.equal(ev.currentBalance, '51000.00');

    // Consistency: bestDay = 2400, net = 3000 (80% > 30%) -> requiredTotal = 8000, additional = 5000
    assert.equal(ev.consistencyAnalysis.isPassing, false);
    assert.equal(ev.consistencyAnalysis.bestDaySharePercent, 80);
    assert.equal(ev.consistencyAnalysis.additionalProfitNeededToDilute, 5000);

    // Cashflow ROI: fees = 167 (fallback eval) + 140 (activation) = 307; payouts = 1800 + 100 = 1900 -> net = +1593
    assert.equal(ev.totalFeesOnAccount, 307);
    assert.equal(ev.totalPayoutsOnAccount, 1900);
    assert.equal(ev.accountNetCashRoi, 1593);

    const ccSummary = buildCommandCenterSummary([ev], payouts, expenses);
    assert.equal(ccSummary.businessSummary.totalFundedCapital, 50000);
    assert.equal(ccSummary.businessSummary.totalPayoutsReceived, 1900);
    assert.equal(ccSummary.businessSummary.totalFeesPaid, 307);
    assert.equal(ccSummary.businessSummary.netCashRoiDollar, 1593);
    assert.equal(ccSummary.firmComparison[0].firmName, 'Apex Trader Funding');
  });

  it('supports Payouts + Achievement auto-creation, Expenses, Reset fees, Promote, and Mark Breached in PGlite', async () => {
    const pool = await createPglitePool();
    await initializeDatabase(pool);

    const authRepository = createAuthRepository(pool);
    const accountsRepository = createAccountsRepository(pool);
    const tradesRepository = createTradesRepository(pool);
    const analyticsRepository = createAnalyticsRepository(pool);
    const propRefereeRepository = createPropRefereeRepository(pool);
    const propLedgerRepository = createPropLedgerRepository(pool);
    const achievementsRepository = createAchievementsRepository(pool);

    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      authRepository,
      accountsRepository,
      tradesRepository,
      analyticsRepository,
      propRefereeRepository,
      propLedgerRepository,
      achievementsRepository,
      rateLimitEnabled: false,
      requireEmailVerification: false,
    });
    const server = app.listen(0);

    try {
      const reg = await sendRequest(server, {
        method: 'POST',
        path: '/api/auth/register',
        body: {
          email: 'command-center@example.com',
          password: 'StrongPassword123!',
          displayName: 'Prop Commander',
        },
      });
      assert.equal(reg.status, 201);
      const token = reg.body.data.accessToken;
      const authHeader = { Authorization: `Bearer ${token}` };

      // Create 2-Step account with $540 Challenge Fee -> auto-seeds CHALLENGE_FEE in prop_expenses
      const accRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: authHeader,
        body: {
          accountName: 'FTMO 100K',
          accountType: 'PROP_CHALLENGE',
          brokerOrFirmName: 'FTMO',
          startingBalance: '100000',
          currency: 'USD',
          propFirmRules: {
            propFirmName: 'FTMO',
            planName: '2-Step Standard',
            drawdownType: 'STATIC',
            phase1TargetAmount: '10000',
            phase2TargetAmount: '5000',
            profitTargetAmount: '10000',
            accountFeeAmount: '540',
            profitSplitPercent: '80',
            dailyDrawdownLimitAmount: '5000',
            maxOverallDrawdownAmount: '10000',
            drawdownBasis: 'BALANCE',
          },
        },
      });
      assert.equal(accRes.status, 201);
      const accountId = accRes.body.data.account.id;

      // 1. Promote Phase 1 -> Phase 2 -> Funded (with $100 activation fee)
      const p2Res = await sendRequest(server, {
        method: 'POST',
        path: `/api/prop-firms/${accountId}/promote-phase`,
        headers: authHeader,
        body: {},
      });
      assert.equal(p2Res.status, 200);
      assert.equal(p2Res.body.data.evaluation.currentPhase, 'PHASE_2');

      const fundedRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/prop-firms/${accountId}/promote-phase`,
        headers: authHeader,
        body: { activationFeeAmount: '100' },
      });
      assert.equal(fundedRes.status, 200);
      assert.equal(fundedRes.body.data.evaluation.currentPhase, 'FUNDED');
      assert.equal(fundedRes.body.data.evaluation.accountType, 'PROP_FUNDED');

      // Log a +$4,000 winning trade on Funded so balance is $104,000
      const tradeRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/trades',
        headers: authHeader,
        body: {
          accountId,
          tradeDate: '2026-11-28',
          pair: 'EUR/USD',
          position: 'BUY',
          status: 'CLOSED',
          outcome: 'WIN',
          netResult: '4000',
        },
      });
      assert.equal(tradeRes.status, 201);

      // 2. Log a $3,000 gross payout (80% split = $2,400 net) + $540 fee refund
      const payoutRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/prop-firms/${accountId}/payouts`,
        headers: authHeader,
        body: {
          grossAmount: '3000',
          profitSplitPercent: '80',
          feeRefundAmount: '540',
          payoutMethod: 'Rise / Bank',
          status: 'RECEIVED',
          notes: 'First FTMO payout + fee refund',
        },
      });
      assert.equal(payoutRes.status, 201);
      assert.equal(payoutRes.body.data.payout.netPayoutAmount, 2400);
      assert.equal(payoutRes.body.data.payout.feeRefundAmount, 540);
      // Funded balance reflects gross withdrawal: 100,000 + 4,000 - 3,000 = 101,000.00
      assert.equal(payoutRes.body.data.evaluation.currentBalance, '101000.00');
      const payoutId = payoutRes.body.data.payout.id;

      // Verify PAYOUT_WITHDRAWAL achievement was automatically created
      const achRes = await sendRequest(server, {
        method: 'GET',
        path: '/api/achievements',
        headers: authHeader,
      });
      assert.equal(achRes.status, 200);
      assert.ok(
        achRes.body.data.achievements.some(
          (a) => a.category === 'PAYOUT_WITHDRAWAL' && a.amount === '2940.00'
        )
      );

      // Verify Command Center ROI = (2400 + 540) - (540 + 100) = +2300.00
      const ccRes = await sendRequest(server, {
        method: 'GET',
        path: '/api/prop-firms/command-center',
        headers: authHeader,
      });
      assert.equal(ccRes.status, 200);
      assert.equal(ccRes.body.data.businessSummary.totalFundedCapital, 100000);
      assert.equal(ccRes.body.data.businessSummary.totalPayoutsReceived, 2940);
      assert.equal(ccRes.body.data.businessSummary.totalFeesPaid, 640);
      assert.equal(ccRes.body.data.businessSummary.netCashRoiDollar, 2300);

      // 3. Mark Breached, then Reset Challenge with $200 resetFeeAmount -> increments expenses
      const breachRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/prop-firms/${accountId}/mark-breached`,
        headers: authHeader,
        body: { failureReason: 'Intraday floating daily drawdown breach' },
      });
      assert.equal(breachRes.status, 200);
      assert.equal(breachRes.body.data.evaluation.accountStatus, 'FAILED');
      assert.equal(
        breachRes.body.data.evaluation.failureReason,
        'Intraday floating daily drawdown breach'
      );

      const resetRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/accounts/${accountId}/reset-challenge`,
        headers: authHeader,
        body: { resetFeeAmount: '200' },
      });
      assert.equal(resetRes.status, 200);
      assert.equal(resetRes.body.data.account.status, 'ACTIVE');
      assert.equal(resetRes.body.data.account.propFirmRules.resetCycle, 2);

      // Command Center fees should now be 640 + 200 = 840
      const ccAfterReset = await sendRequest(server, {
        method: 'GET',
        path: '/api/prop-firms/command-center',
        headers: authHeader,
      });
      assert.equal(ccAfterReset.status, 200);
      assert.equal(ccAfterReset.body.data.businessSummary.totalFeesPaid, 840);
      assert.equal(ccAfterReset.body.data.businessSummary.netCashRoiDollar, 2100);

      // 4. Delete payout
      const delRes = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/prop-firms/payouts/${payoutId}`,
        headers: authHeader,
      });
      assert.equal(delRes.status, 200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await pool.end();
    }
  });
});
