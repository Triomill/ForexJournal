import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function createInMemoryAccountsRepository() {
  const accounts = new Map();
  const riskSettings = new Map();
  const propFirmRules = new Map();
  const mockTradeStats = new Map(); // accountId -> { net_profit_loss, total_closed_trades, open_trades_count }
  let transactionCount = 0;

  function hydrateAccount(acc) {
    const rs = riskSettings.get(acc.id);
    const pf = propFirmRules.get(acc.id);
    const stats = mockTradeStats.get(acc.id) || {
      net_profit_loss: '0',
      total_closed_trades: 0,
      open_trades_count: 0,
    };

    return {
      ...acc,
      net_profit_loss: stats.net_profit_loss,
      total_closed_trades: stats.total_closed_trades,
      open_trades_count: stats.open_trades_count,
      rs_id: rs?.id ?? null,
      max_risk_per_trade_percent: rs?.max_risk_per_trade_percent ?? null,
      max_risk_per_trade_amount: rs?.max_risk_per_trade_amount ?? null,
      max_daily_loss_amount: rs?.max_daily_loss_amount ?? null,
      max_daily_loss_percent: rs?.max_daily_loss_percent ?? null,
      max_weekly_loss_amount: rs?.max_weekly_loss_amount ?? null,
      rs_max_overall_drawdown_amount: rs?.max_overall_drawdown_amount ?? null,
      rs_max_overall_drawdown_percent: rs?.max_overall_drawdown_percent ?? null,
      max_trades_per_day: rs?.max_trades_per_day ?? null,
      max_consecutive_losses: rs?.max_consecutive_losses ?? null,
      min_risk_reward_target: rs?.min_risk_reward_target ?? null,
      rs_updated_at: rs?.updated_at ?? null,
      pf_id: pf?.id ?? null,
      prop_firm_name: pf?.prop_firm_name ?? null,
      challenge_type: pf?.challenge_type ?? null,
      plan_name: pf?.plan_name ?? null,
      evaluation_stage: pf?.evaluation_stage ?? null,
      drawdown_type: pf?.drawdown_type ?? null,
      consistency_rule_percent: pf?.consistency_rule_percent ?? null,
      profit_target_amount: pf?.profit_target_amount ?? null,
      phase1_target_amount: pf?.phase1_target_amount ?? null,
      phase2_target_amount: pf?.phase2_target_amount ?? null,
      account_fee_amount: pf?.account_fee_amount ?? null,
      profit_split_percent: pf?.profit_split_percent ?? null,
      profit_target_percent: pf?.profit_target_percent ?? null,
      daily_drawdown_limit_amount: pf?.daily_drawdown_limit_amount ?? null,
      daily_drawdown_limit_percent: pf?.daily_drawdown_limit_percent ?? null,
      pf_max_overall_drawdown_amount: pf?.max_overall_drawdown_amount ?? null,
      pf_max_overall_drawdown_percent: pf?.max_overall_drawdown_percent ?? null,
      drawdown_basis: pf?.drawdown_basis ?? null,
      min_trading_days: pf?.min_trading_days ?? null,
      max_trading_days: pf?.max_trading_days ?? null,
      started_at: pf?.started_at ?? null,
      ended_at: pf?.ended_at ?? null,
      pf_updated_at: pf?.updated_at ?? null,
    };
  }

  return {
    mockTradeStats,
    getTransactionCount: () => transactionCount,

    async withTransaction(callback) {
      transactionCount += 1;
      return callback({});
    },

    async createAccount(userId, input) {
      const now = new Date().toISOString();
      const acc = {
        id: crypto.randomUUID(),
        user_id: userId,
        name: input.accountName,
        account_type: input.accountType,
        broker_or_firm: input.brokerOrFirmName,
        connection_method: input.connectionMethod ?? 'MANUAL',
        market_category: input.marketCategory ?? null,
        mt5_login: input.mt5Login ?? null,
        mt5_server: input.mt5Server ?? null,
        starting_balance: input.startingBalance,
        currency: input.currency,
        status: input.status,
        notes: input.notes,
        include_in_aggregates: input.includeInAggregates,
        created_at: now,
        updated_at: now,
      };
      accounts.set(acc.id, acc);
      return acc;
    },

    async findAllByUser(userId, filters = {}) {
      const results = [];
      for (const acc of accounts.values()) {
        if (acc.user_id !== userId) continue;
        if (filters.status) {
          if (acc.status !== filters.status) continue;
        } else if (filters.includeArchived === false && acc.status === 'ARCHIVED') {
          continue;
        }
        if (filters.accountType && acc.account_type !== filters.accountType) continue;
        if (filters.currency && acc.currency !== filters.currency) continue;
        results.push(hydrateAccount(acc));
      }
      return results;
    },

    async findByIdAndUser(accountId, userId) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return null;
      return hydrateAccount(acc);
    },

    async updateByIdAndUser(accountId, userId, updates) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return null;
      if (updates.accountName !== undefined) acc.name = updates.accountName;
      if (updates.accountType !== undefined) acc.account_type = updates.accountType;
      if (updates.brokerOrFirmName !== undefined) acc.broker_or_firm = updates.brokerOrFirmName;
      if (updates.connectionMethod !== undefined) acc.connection_method = updates.connectionMethod;
      if (updates.marketCategory !== undefined) acc.market_category = updates.marketCategory;
      if (updates.mt5Login !== undefined) acc.mt5_login = updates.mt5Login;
      if (updates.mt5Server !== undefined) acc.mt5_server = updates.mt5Server;
      if (updates.startingBalance !== undefined) acc.starting_balance = updates.startingBalance;
      if (updates.currency !== undefined) acc.currency = updates.currency;
      if (updates.status !== undefined) acc.status = updates.status;
      if (updates.notes !== undefined) acc.notes = updates.notes;
      if (updates.includeInAggregates !== undefined) {
        acc.include_in_aggregates = updates.includeInAggregates;
      }
      acc.updated_at = new Date().toISOString();
      return hydrateAccount(acc);
    },

    async countAccountTrades(accountId, userId) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return 0;
      const stats = mockTradeStats.get(accountId) || {};
      return (stats.total_closed_trades || 0) + (stats.open_trades_count || 0);
    },

    async deleteByIdAndUser(accountId, userId) {
      const acc = accounts.get(accountId);
      if (!acc || acc.user_id !== userId) return null;
      accounts.delete(accountId);
      riskSettings.delete(accountId);
      propFirmRules.delete(accountId);
      return { id: accountId };
    },

    async findRiskSettings(accountId, userId) {
      const rs = riskSettings.get(accountId);
      if (!rs || rs.user_id !== userId) return null;
      return { ...rs };
    },

    async upsertRiskSettings(accountId, userId, settings) {
      const now = new Date().toISOString();
      const existing = riskSettings.get(accountId);
      const row = {
        id: existing?.id || crypto.randomUUID(),
        user_id: userId,
        account_id: accountId,
        max_risk_per_trade_percent: settings.maxRiskPerTradePercent,
        max_risk_per_trade_amount: settings.maxRiskPerTradeAmount,
        max_daily_loss_amount: settings.maxDailyLossAmount,
        max_daily_loss_percent: settings.maxDailyLossPercent,
        max_weekly_loss_amount: settings.maxWeeklyLossAmount,
        max_overall_drawdown_amount: settings.maxOverallDrawdownAmount,
        max_overall_drawdown_percent: settings.maxOverallDrawdownPercent,
        max_trades_per_day: settings.maxTradesPerDay,
        max_consecutive_losses: settings.maxConsecutiveLosses,
        min_risk_reward_target: settings.minRiskRewardTarget,
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      riskSettings.set(accountId, row);
      return { ...row };
    },

    async findPropFirmRules(accountId, userId) {
      const pf = propFirmRules.get(accountId);
      if (!pf || pf.user_id !== userId) return null;
      return { ...pf };
    },

    async upsertPropFirmRules(accountId, userId, rules) {
      const now = new Date().toISOString();
      const existing = propFirmRules.get(accountId);
      const row = {
        id: existing?.id || crypto.randomUUID(),
        user_id: userId,
        account_id: accountId,
        prop_firm_name: rules.propFirmName,
        challenge_type: rules.challengeType,
        plan_name: rules.planName ?? null,
        evaluation_stage: rules.evaluationStage,
        drawdown_type: rules.drawdownType ?? 'STATIC',
        consistency_rule_percent: rules.consistencyRulePercent ?? '0',
        profit_target_amount: rules.profitTargetAmount,
        phase1_target_amount: rules.phase1TargetAmount ?? null,
        phase2_target_amount: rules.phase2TargetAmount ?? null,
        account_fee_amount: rules.accountFeeAmount ?? null,
        profit_split_percent: rules.profitSplitPercent ?? null,
        profit_target_percent: rules.profitTargetPercent,
        daily_drawdown_limit_amount: rules.dailyDrawdownLimitAmount,
        daily_drawdown_limit_percent: rules.dailyDrawdownLimitPercent,
        max_overall_drawdown_amount: rules.maxOverallDrawdownAmount,
        max_overall_drawdown_percent: rules.maxOverallDrawdownPercent,
        drawdown_basis: rules.drawdownBasis,
        min_trading_days: rules.minTradingDays,
        max_trading_days: rules.maxTradingDays,
        started_at: rules.startedAt,
        ended_at: rules.endedAt,
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      propFirmRules.set(accountId, row);
      return { ...row };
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
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : null,
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function signTestToken(userId, email = 'user@example.com') {
  return jwt.sign({ email, role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Trading Accounts, Risk Settings & Prop Firm Rules (/api/accounts & /api/v1/accounts)', () => {
  it('requires authentication and enforces cross-user ownership isolation (BR-020)', async () => {
    const repo = createInMemoryAccountsRepository();
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      accountsRepository: repo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();
    const tokenA = signTestToken(userA, 'a@example.com');
    const tokenB = signTestToken(userB, 'b@example.com');

    try {
      const unauth = await sendRequest(server, { path: '/api/accounts' });
      assert.equal(unauth.status, 401);

      const createRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: {
          accountName: 'IC Markets Live',
          accountType: 'LIVE',
          brokerOrFirmName: 'IC Markets',
          startingBalance: '10000.10',
          notes: 'Primary EURUSD account',
        },
      });

      assert.equal(createRes.status, 201);
      const accountId = createRes.body.data.account.id;
      assert.equal(createRes.body.data.account.currency, 'USD'); // default USD
      assert.equal(createRes.body.data.account.status, 'ACTIVE');
      assert.equal(createRes.body.data.account.notes, 'Primary EURUSD account');
      assert.ok(repo.getTransactionCount() >= 1);

      // User B cannot view, update, archive, modify risk/prop rules, or delete User A's account
      const getB = await sendRequest(server, {
        path: `/api/v1/accounts/${accountId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(getB.status, 404);

      const patchB = await sendRequest(server, {
        method: 'PATCH',
        path: `/api/accounts/${accountId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
        body: { accountName: 'Hijacked' },
      });
      assert.equal(patchB.status, 404);

      const riskB = await sendRequest(server, {
        method: 'PUT',
        path: `/api/accounts/${accountId}/risk-settings`,
        headers: { Authorization: `Bearer ${tokenB}` },
        body: { maxDailyLossAmount: 500 },
      });
      assert.equal(riskB.status, 404);

      const deleteB = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/accounts/${accountId}`,
        headers: { Authorization: `Bearer ${tokenB}` },
      });
      assert.equal(deleteB.status, 404);

      const badUuid = await sendRequest(server, {
        path: '/api/accounts/not-a-uuid',
        headers: { Authorization: `Bearer ${tokenA}` },
      });
      assert.equal(badUuid.status, 400);
      assert.equal(badUuid.body.error.code, 'INVALID_ID');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('creates LIVE, DEMO, PROP_CHALLENGE, and PROP_FUNDED accounts with atomic riskSettings/propFirmRules and NULL preservation (BR-006)', async () => {
    const repo = createInMemoryAccountsRepository();
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      accountsRepository: repo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);

    const userId = crypto.randomUUID();
    const token = signTestToken(userId, 'trader@example.com');

    try {
      // 1. LIVE account with partial riskSettings (omitted limits remain NULL, never 0)
      const liveRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'Personal Live',
          accountType: 'LIVE',
          startingBalance: '0.10',
          currency: 'USD',
          riskSettings: {
            maxRiskPerTradePercent: 1.5,
            maxDailyLossAmount: 300,
          },
        },
      });
      assert.equal(liveRes.status, 201);
      const liveId = liveRes.body.data.account.id;
      assert.equal(liveRes.body.data.account.riskSettings.maxRiskPerTradePercent, '1.50');
      assert.equal(liveRes.body.data.account.riskSettings.maxDailyLossAmount, '300.00');
      assert.equal(liveRes.body.data.account.riskSettings.maxDailyLossPercent, null);
      assert.equal(liveRes.body.data.account.riskSettings.maxWeeklyLossAmount, null);
      assert.equal(liveRes.body.data.account.riskSettings.maxTradesPerDay, null);
      assert.equal(liveRes.body.data.account.propFirmRules, null);

      // Exact BigInt decimal balance test (0.10 + 0.20 === 0.30)
      repo.mockTradeStats.set(liveId, {
        net_profit_loss: '0.2000',
        total_closed_trades: 2,
        open_trades_count: 1,
      });

      const liveDetail = await sendRequest(server, {
        path: `/api/v1/accounts/${liveId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(liveDetail.status, 200);
      assert.equal(liveDetail.body.data.account.currentBalance, '0.30');
      assert.equal(liveDetail.body.data.account.netProfitLoss, '0.20');
      assert.equal(liveDetail.body.data.account.totalClosedTrades, 2);
      assert.equal(liveDetail.body.data.account.openTradesCount, 1);

      // 2. DEMO account without riskSettings still creates atomic empty risk_settings with NULLs
      const demoRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'Practice Demo',
          accountType: 'DEMO',
          startingBalance: 50000,
          currency: 'GBP',
        },
      });
      assert.equal(demoRes.status, 201);
      assert.ok(demoRes.body.data.account.riskSettings);
      assert.equal(demoRes.body.data.account.riskSettings.maxRiskPerTradeAmount, null);

      // 3. PROP_CHALLENGE account with full configurable propFirmRules
      const challengeRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'FTMO 100K Phase 1',
          accountType: 'PROP_CHALLENGE',
          brokerOrFirmName: 'FTMO',
          startingBalance: 100000,
          currency: 'EUR',
          propFirmRules: {
            propFirmName: 'FTMO',
            challengeType: '2-Step',
            evaluationStage: 'EVALUATION',
            profitTargetAmount: 10000,
            profitTargetPercent: 10,
            dailyDrawdownLimitAmount: 5000,
            dailyDrawdownLimitPercent: 5,
            maxOverallDrawdownAmount: 10000,
            maxOverallDrawdownPercent: 10,
            minTradingDays: 4,
          },
        },
      });
      assert.equal(challengeRes.status, 201);
      const challengeId = challengeRes.body.data.account.id;
      assert.equal(challengeRes.body.data.account.propFirmRules.profitTargetPercent, '10.00');
      assert.equal(challengeRes.body.data.account.propFirmRules.maxTradingDays, null);

      // 4. PROP_FUNDED account automatically provisions prop_firm_rules with FUNDED stage even if omitted
      const fundedRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'FTMO Funded',
          accountType: 'PROP_FUNDED',
          brokerOrFirmName: 'FTMO',
          startingBalance: 100000,
          currency: 'EUR',
        },
      });
      assert.equal(fundedRes.status, 201);
      assert.equal(fundedRes.body.data.account.propFirmRules.evaluationStage, 'FUNDED');
      assert.equal(fundedRes.body.data.account.propFirmRules.profitTargetAmount, null);

      // 5. Reject propFirmRules on LIVE/DEMO account
      const invalidProp = await sendRequest(server, {
        method: 'PUT',
        path: `/api/accounts/${liveId}/prop-firm-rules`,
        headers: { Authorization: `Bearer ${token}` },
        body: { propFirmName: 'FTMO', profitTargetAmount: 5000 },
      });
      assert.equal(invalidProp.status, 400);

      // 6. Dedicated PUT risk-settings & PUT prop-firm-rules endpoints
      const riskPut = await sendRequest(server, {
        method: 'PUT',
        path: `/api/accounts/${liveId}/risk-settings`,
        headers: { Authorization: `Bearer ${token}` },
        body: {
          maxRiskPerTradePercent: 2,
          maxTradesPerDay: 3,
          minRiskRewardTarget: 2.5,
        },
      });
      assert.equal(riskPut.status, 200);
      assert.equal(riskPut.body.data.riskSettings.maxRiskPerTradePercent, '2.00');
      assert.equal(riskPut.body.data.riskSettings.maxTradesPerDay, 3);
      assert.equal(riskPut.body.data.riskSettings.minRiskRewardTarget, '2.50');
      assert.equal(riskPut.body.data.riskSettings.maxDailyLossAmount, null);

      const propPut = await sendRequest(server, {
        method: 'PUT',
        path: `/api/accounts/${challengeId}/prop-firm-rules`,
        headers: { Authorization: `Bearer ${token}` },
        body: {
          propFirmName: 'FTMO',
          evaluationStage: 'PASSED',
          profitTargetPercent: 10,
        },
      });
      assert.equal(propPut.status, 200);
      assert.equal(propPut.body.data.propFirmRules.evaluationStage, 'PASSED');

      // 7. Status transition & POST /archive preserve accountType and records
      const statusPatch = await sendRequest(server, {
        method: 'PATCH',
        path: `/api/accounts/${challengeId}`,
        headers: { Authorization: `Bearer ${token}` },
        body: { status: 'PASSED' },
      });
      assert.equal(statusPatch.status, 200);
      assert.equal(statusPatch.body.data.account.status, 'PASSED');
      assert.equal(statusPatch.body.data.account.accountType, 'PROP_CHALLENGE');

      const archiveRes = await sendRequest(server, {
        method: 'POST',
        path: `/api/accounts/${challengeId}/archive`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(archiveRes.status, 200);
      assert.equal(archiveRes.body.data.account.status, 'ARCHIVED');

      // Filter with includeArchived=false & currency=EUR
      const nonArchivedEur = await sendRequest(server, {
        path: '/api/accounts?currency=EUR&includeArchived=false',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(nonArchivedEur.status, 200);
      assert.equal(nonArchivedEur.body.data.accounts.length, 1);
      assert.equal(nonArchivedEur.body.data.accounts[0].accountName, 'FTMO Funded');

      // 8. Deletion safeguard when trades exist (409 unless confirmDeleteTrades=true)
      const blockedDelete = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/accounts/${liveId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(blockedDelete.status, 409);
      assert.equal(blockedDelete.body.error.code, 'ACCOUNT_HAS_TRADES');

      const confirmedDelete = await sendRequest(server, {
        method: 'DELETE',
        path: `/api/accounts/${liveId}?confirmDeleteTrades=true`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(confirmedDelete.status, 200);
      assert.equal(confirmedDelete.body.data.deletedId, liveId);

      // 9. Wizard fields: MT5_AUTO, marketCategory, planName, drawdownType, consistencyRulePercent, phase targets, fee, profitSplit
      const wizardPropRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'FTMO 10K #1',
          accountType: 'PROP_CHALLENGE',
          brokerOrFirmName: 'FTMO',
          connectionMethod: 'MT5_AUTO',
          marketCategory: 'CFD_FOREX',
          mt5Login: '51908821',
          mt5Server: 'FTMO-Demo',
          startingBalance: 10000,
          currency: 'USD',
          propFirmRules: {
            propFirmName: 'FTMO',
            planName: 'Challenge — 2 Step',
            challengeType: '2-STEP',
            evaluationStage: 'EVALUATION',
            drawdownType: 'STATIC',
            consistencyRulePercent: 0,
            phase1TargetAmount: 1000,
            phase2TargetAmount: 500,
            accountFeeAmount: 89,
            dailyDrawdownLimitAmount: 500,
            dailyDrawdownLimitPercent: 5,
            maxOverallDrawdownAmount: 1000,
            maxOverallDrawdownPercent: 10,
            minTradingDays: 4,
          },
        },
      });
      assert.equal(wizardPropRes.status, 201);
      const wiz = wizardPropRes.body.data.account;
      assert.equal(wiz.connectionMethod, 'MT5_AUTO');
      assert.equal(wiz.marketCategory, 'CFD_FOREX');
      assert.equal(wiz.mt5Login, '51908821');
      assert.equal(wiz.mt5Server, 'FTMO-Demo');
      assert.equal(wiz.propFirmRules.planName, 'Challenge — 2 Step');
      assert.equal(wiz.propFirmRules.drawdownType, 'STATIC');
      assert.equal(wiz.propFirmRules.consistencyRulePercent, '0.00');
      assert.equal(wiz.propFirmRules.phase1TargetAmount, '1000.00');
      assert.equal(wiz.propFirmRules.phase2TargetAmount, '500.00');
      assert.equal(wiz.propFirmRules.accountFeeAmount, '89.00');

      const wizardFundedRes = await sendRequest(server, {
        method: 'POST',
        path: '/api/accounts',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          accountName: 'Apex 50K PA #1',
          accountType: 'PROP_FUNDED',
          brokerOrFirmName: 'Apex Trader Funding',
          connectionMethod: 'MANUAL',
          marketCategory: 'FUTURES',
          startingBalance: 50000,
          currency: 'USD',
          propFirmRules: {
            propFirmName: 'Apex Trader Funding',
            planName: 'PA Funded Account',
            evaluationStage: 'FUNDED',
            drawdownType: 'EOD_TRAILING',
            consistencyRulePercent: 30,
            profitSplitPercent: 90,
            dailyDrawdownLimitAmount: 0,
            maxOverallDrawdownAmount: 2500,
            minTradingDays: 8,
          },
        },
      });
      assert.equal(wizardFundedRes.status, 201);
      const fundedWiz = wizardFundedRes.body.data.account;
      assert.equal(fundedWiz.marketCategory, 'FUTURES');
      assert.equal(fundedWiz.propFirmRules.drawdownType, 'EOD_TRAILING');
      assert.equal(fundedWiz.propFirmRules.consistencyRulePercent, '30.00');
      assert.equal(fundedWiz.propFirmRules.profitSplitPercent, '90.00');
      assert.equal(fundedWiz.propFirmRules.dailyDrawdownLimitAmount, null);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
