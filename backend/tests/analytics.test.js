import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { computeTruthAnalyticsHub } from '../src/modules/analytics/analytics.hub.js';

const TEST_JWT_SECRET = 'test_jwt_secret_key_that_is_at_least_32_chars_long';

function createInMemoryAnalyticsRepository({ accounts, trades, riskSettings, journals }) {
  return {
    async findAccountsByUser(userId, accountIds = null) {
      return accounts.filter(
        (a) => a.user_id === userId && (!accountIds || accountIds.includes(a.id))
      );
    },

    async findTradesForAnalytics(userId, filters = {}) {
      for (const dateBoundary of [filters.startDate, filters.endDate]) {
        if (dateBoundary) {
          const [y, m, d] = dateBoundary.split('-').map(Number);
          const check = new Date(Date.UTC(y, m - 1, d));
          if (
            check.getUTCFullYear() !== y ||
            check.getUTCMonth() + 1 !== m ||
            check.getUTCDate() !== d
          ) {
            throw new Error(`Invalid SQL date boundary: ${dateBoundary}`);
          }
        }
      }
      return trades.filter((t) => {
        if (t.user_id !== userId) return false;
        if (filters.accountIds && !filters.accountIds.includes(t.account_id)) return false;
        if (filters.startDate && t.trade_date < filters.startDate) return false;
        if (filters.endDate && t.trade_date > filters.endDate) return false;
        if (filters.pair && t.pair !== filters.pair) return false;
        if (filters.strategyId && t.strategy_id !== filters.strategyId) return false;
        if (filters.position && t.position !== filters.position) return false;
        if (filters.outcome && t.outcome !== filters.outcome) return false;
        if (filters.tradingSession && t.trading_session !== filters.tradingSession) return false;
        if (filters.planCompliance !== undefined && t.plan_compliance !== filters.planCompliance) {
          return false;
        }
        return true;
      });
    },

    async findRiskSettingsByAccount(accountId, userId) {
      return (
        riskSettings.find((r) => r.account_id === accountId && r.user_id === userId) || null
      );
    },

    async findJournalsByMonth(userId, { month, accountIds = null }) {
      return journals.filter(
        (j) =>
          j.user_id === userId &&
          j.journal_date.startsWith(month) &&
          (!accountIds || accountIds.includes(j.account_id))
      );
    },

    async findPropFirmEvaluations() {
      return [];
    },
  };
}

function sendRequest(server, { path, headers = {} }) {
  return new Promise((resolve, reject) => {
    const { port } = server.address();
    const req = http.get(`http://127.0.0.1:${port}${path}`, { headers }, (res) => {
      let raw = '';
      res.on('data', (c) => {
        raw += c;
      });
      res.on('end', () => {
        resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
      });
    });
    req.on('error', reject);
  });
}

function signToken(userId) {
  return jwt.sign({ email: 'trader@example.com', role: 'TRADER' }, TEST_JWT_SECRET, {
    subject: userId,
    expiresIn: '15m',
  });
}

describe('Dashboard, Analytics, Risk Monitoring & Calendar (/api/analytics)', () => {
  it('computes Section 17 metrics, excludes OPEN trades (BR-010), prevents mixed-currency addition (BR-012), and builds calendar & risk warnings', async () => {
    const userId = crypto.randomUUID();
    const usdAccId = crypto.randomUUID();
    const eurAccId = crypto.randomUUID();
    const stratId = crypto.randomUUID();

    const accounts = [
      {
        id: usdAccId,
        user_id: userId,
        name: 'USD Live',
        account_type: 'LIVE',
        starting_balance: '10000.0000',
        currency: 'USD',
        status: 'ACTIVE',
        include_in_aggregates: true,
      },
      {
        id: eurAccId,
        user_id: userId,
        name: 'EUR Demo',
        account_type: 'DEMO',
        starting_balance: '5000.0000',
        currency: 'EUR',
        status: 'ACTIVE',
        include_in_aggregates: true,
      },
    ];

    const trades = [
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: usdAccId,
        account_name: 'USD Live',
        account_currency: 'USD',
        strategy_id: stratId,
        strategy_name: 'Breakout',
        trade_date: '2026-11-02',
        opened_at: '2026-11-02T08:15:00.000Z',
        closed_at: '2026-11-02T10:00:00.000Z',
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'CLOSED',
        net_result: '400.0000',
        outcome: 'WIN',
        r_multiple: '2.5000',
        entry_price: '1.100000',
        stop_loss: '1.095000',
        take_profit: '1.110000',
        trading_session: 'LONDON',
        emotions_before: ['Calm'],
        emotions_during: ['Focused'],
        emotions_after: ['Satisfied'],
        entry_confidence: 8,
        mistakes: [],
        plan_compliance: true,
        created_at: '2026-11-02T10:00:00.000Z',
      },
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: usdAccId,
        account_name: 'USD Live',
        account_currency: 'USD',
        strategy_id: stratId,
        strategy_name: 'Breakout',
        trade_date: '2026-11-03',
        opened_at: '2026-11-03T14:00:00.000Z',
        closed_at: '2026-11-03T15:30:00.000Z',
        pair: 'GBP/USD',
        position: 'SELL',
        status: 'CLOSED',
        net_result: '-150.0000',
        outcome: 'LOSS',
        r_multiple: '-1.0000',
        entry_price: null,
        stop_loss: null,
        take_profit: null,
        trading_session: 'NEW_YORK',
        emotions_before: ['Impatient'],
        emotions_during: ['Anxious'],
        emotions_after: ['Frustrated'],
        entry_confidence: 5,
        mistakes: ['FOMO Entry'],
        plan_compliance: false,
        created_at: '2026-11-03T15:30:00.000Z',
      },
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: usdAccId,
        account_name: 'USD Live',
        account_currency: 'USD',
        strategy_id: stratId,
        strategy_name: 'Breakout',
        trade_date: '2026-11-03',
        opened_at: null,
        closed_at: null,
        pair: 'USD/JPY',
        position: 'BUY',
        status: 'CLOSED',
        net_result: '-100.0000',
        outcome: 'LOSS',
        r_multiple: null,
        entry_price: null,
        stop_loss: null,
        take_profit: null,
        trading_session: 'NEW_YORK',
        emotions_before: ['Impatient'],
        emotions_during: ['Anxious'],
        emotions_after: ['Frustrated'],
        entry_confidence: 4,
        mistakes: ['Revenge Trade'],
        plan_compliance: false,
        created_at: '2026-11-03T16:00:00.000Z',
      },
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: usdAccId,
        account_name: 'USD Live',
        account_currency: 'USD',
        strategy_id: null,
        strategy_name: null,
        trade_date: '2026-11-04',
        opened_at: null,
        closed_at: null,
        pair: 'EUR/USD',
        position: 'BUY',
        status: 'OPEN',
        net_result: null,
        outcome: 'PENDING',
        entry_price: null,
        stop_loss: null,
        take_profit: null,
        trading_session: null,
        emotions_before: [],
        emotions_during: [],
        emotions_after: [],
        entry_confidence: null,
        mistakes: [],
        plan_compliance: null,
        created_at: '2026-11-04T09:00:00.000Z',
      },
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: eurAccId,
        account_name: 'EUR Demo',
        account_currency: 'EUR',
        strategy_id: null,
        strategy_name: null,
        trade_date: '2026-11-05',
        opened_at: null,
        closed_at: null,
        pair: 'EUR/GBP',
        position: 'SELL',
        status: 'CLOSED',
        net_result: '200.0000',
        outcome: 'WIN',
        entry_price: null,
        stop_loss: null,
        take_profit: null,
        trading_session: 'LONDON',
        emotions_before: ['Calm'],
        emotions_during: [],
        emotions_after: [],
        entry_confidence: 9,
        mistakes: [],
        plan_compliance: true,
        created_at: '2026-11-05T11:00:00.000Z',
      },
    ];

    const riskSettings = [
      {
        user_id: userId,
        account_id: usdAccId,
        max_daily_loss_amount: '200.0000',
        max_weekly_loss_amount: null,
        max_overall_drawdown_amount: '220.0000',
        max_trades_per_day: null,
        max_consecutive_losses: 2,
      },
    ];

    const journals = [
      {
        id: crypto.randomUUID(),
        user_id: userId,
        account_id: usdAccId,
        journal_date: '2026-11-06',
        is_no_trade_day: true,
      },
    ];

    const repo = createInMemoryAnalyticsRepository({
      accounts,
      trades,
      riskSettings,
      journals,
    });
    const app = createApp({
      getJwtSecret: () => TEST_JWT_SECRET,
      analyticsRepository: repo,
      rateLimitEnabled: false,
    });
    const server = app.listen(0);
    const token = signToken(userId);

    try {
      // 1. Individual USD account dashboard (OPEN trade excluded per BR-010)
      const usdDash = await sendRequest(server, {
        path: `/api/analytics/dashboard?accountId=${usdAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(usdDash.status, 200);
      assert.equal(usdDash.body.data.currency, 'USD');
      assert.equal(usdDash.body.data.openTradesCount, 1);
      assert.equal(usdDash.body.data.totalTrades, 3);
      assert.equal(usdDash.body.data.netProfitLoss, '150.00');
      assert.equal(usdDash.body.data.currentBalance, '10150.00');
      assert.equal(usdDash.body.data.winRate, '33.33');
      assert.equal(usdDash.body.data.profitFactor, '1.60'); // 400 / 250 = 1.60
      assert.ok(usdDash.body.data.dailyPerformance.length >= 2);
      assert.ok(usdDash.body.data.strategyBreakdown.length >= 1);
      assert.equal(usdDash.body.data.drawdown.maxDrawdownAmount, '250.00'); // peaked at 10400, dropped to 10150

      // 1b. Zero-loss edge case: EUR account has only winning trades -> profitFactor is null with NO_LOSSES
      const eurDash = await sendRequest(server, {
        path: `/api/analytics/dashboard?accountId=${eurAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(eurDash.status, 200);
      assert.equal(eurDash.body.data.profitFactor, null);
      assert.equal(eurDash.body.data.profitFactorStatus, 'NO_LOSSES');

      // 1c. EUR risk analytics with missing SL/TP returns INSUFFICIENT_DATA for R:R
      const eurRisk = await sendRequest(server, {
        path: `/api/analytics/risk?accountId=${eurAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(eurRisk.status, 200);
      assert.equal(eurRisk.body.data.riskRewardSummary.status, 'INSUFFICIENT_DATA');
      assert.equal(eurRisk.body.data.riskRewardSummary.averagePlannedRiskReward, null);

      // 2. Aggregated dashboard across USD + EUR detects currency conflict (BR-012)
      const aggDash = await sendRequest(server, {
        path: '/api/analytics/dashboard',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(aggDash.status, 200);
      assert.equal(aggDash.body.data.currencyConflict, true);
      assert.equal(aggDash.body.data.metrics.netProfitLoss, null);
      assert.equal(aggDash.body.data.byCurrency.USD.metrics.netProfitLoss, '150.00');
      assert.equal(aggDash.body.data.byCurrency.EUR.metrics.netProfitLoss, '200.00');

      // 3. Risk analytics triggers drawdown & consecutive-loss breaches + includes BR-019 disclaimer
      const riskRes = await sendRequest(server, {
        path: `/api/analytics/risk?accountId=${usdAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(riskRes.status, 200);
      assert.equal(riskRes.body.data.drawdown.maxConsecutiveLosses, 2);
      assert.equal(riskRes.body.data.riskReward.tradesWithRiskRewardData, 1);
      assert.equal(riskRes.body.data.riskReward.tradesMissingRiskRewardData, 2);
      assert.equal(riskRes.body.data.riskReward.averagePlannedRiskReward, '2.00');
      assert.ok(
        riskRes.body.data.monitoring.warnings.some((w) => w.metric === 'MAX_OVERALL_DRAWDOWN' && w.severity === 'BREACHED')
      );
      assert.ok(
        riskRes.body.data.monitoring.warnings.some((w) => w.metric === 'MAX_CONSECUTIVE_LOSSES' && w.severity === 'BREACHED')
      );
      assert.match(riskRes.body.data.monitoring.disclaimer, /broker or prop firm/i);

      // 4. Performance & Time Analysis (/time) + Psychology + Account Comparison (/accounts-comparison)
      const perfRes = await sendRequest(server, {
        path: `/api/v1/analytics/time?accountId=${usdAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(perfRes.status, 200);
      assert.equal(perfRes.body.data.timeAnalysis.tradesMissingExecutionHour, 1);
      assert.ok(perfRes.body.data.timeAnalysis.bySession.some((s) => s.label === 'LONDON' && s.netProfitLoss === '400.00'));

      const psychRes = await sendRequest(server, {
        path: `/api/analytics/psychology?accountId=${usdAccId}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(psychRes.status, 200);
      assert.ok(psychRes.body.data.byPlanCompliance.some((g) => g.label === 'FOLLOWED_PLAN' && g.winRate === '100.00'));
      assert.ok(psychRes.body.data.byMistake.some((m) => m.label === 'FOMO Entry'));

      const cmpRes = await sendRequest(server, {
        path: '/api/analytics/accounts-comparison',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(cmpRes.status, 200);
      assert.equal(cmpRes.body.data.accounts.length, 2);

      // 5. Trading Calendar (/api/calendar?year=2026&month=11) distinguishes profit, loss, no-trade journaled day, and no-activity days
      const calRes = await sendRequest(server, {
        path: `/api/calendar?accountId=${usdAccId}&year=2026&month=11`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(calRes.status, 200);
      const day2 = calRes.body.data.days.find((d) => d.date === '2026-11-02');
      const day3 = calRes.body.data.days.find((d) => d.date === '2026-11-03');
      const day6 = calRes.body.data.days.find((d) => d.date === '2026-11-06');
      const day7 = calRes.body.data.days.find((d) => d.date === '2026-11-07');
      assert.equal(day2.dayStatus, 'PROFIT');
      assert.equal(day2.netProfitLoss, '400.00');
      assert.equal(day2.totalR, '2.50');
      assert.equal(day2.wins, 1);
      assert.equal(day2.losses, 0);
      assert.equal(day2.tradeCount, 1);
      assert.equal(day2.isNoTradeDay, false);
      assert.equal(day3.dayStatus, 'LOSS');
      assert.equal(day3.netProfitLoss, '-250.00');
      assert.equal(day3.totalR, '-1.00');
      assert.equal(day3.wins, 0);
      assert.equal(day3.losses, 2);
      assert.equal(day3.tradeCount, 2);
      assert.equal(day3.isNoTradeDay, false);
      assert.equal(day6.dayStatus, 'NO_TRADE_JOURNALED');
      assert.equal(day6.hasJournalEntry, true);
      assert.equal(day6.isNoTradeDay, true);
      assert.equal(day7.dayStatus, 'NO_ACTIVITY');
      assert.equal(day7.netProfitLoss, null);
      assert.equal(day7.totalR, null);
      assert.equal(calRes.body.data.monthlySummary.netProfitLoss, '150.00');
      assert.equal(calRes.body.data.monthlySummary.totalR, '1.50');
      assert.ok(calRes.body.data.weeklySummaries.length >= 5);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('Truth & Edge Analytics Hub (/api/analytics)', () => {
  it('computes overview, drawdown underwater curve, rule adherence, costliest habit, conviction buckets, edge breakdowns, and no-trade day intelligence', () => {
    const trades = [
      {
        id: '1',
        trade_date: '2026-11-02', // Mon
        pair: 'XAUUSD',
        position: 'BUY',
        status: 'CLOSED',
        outcome: 'WIN',
        net_result: '500.00',
        r_multiple: '2.50',
        trading_session: 'NY_AM',
        trade_grade: 'S',
        strategy_id: 's1',
        strategy_name: 'Silver Bullet',
        plan_compliance: true,
        entry_confidence: 85,
        emotions_before: ['Calm', 'Focused'],
        emotions_during: ['Disciplined'],
        emotions_after: [],
        mistakes: [],
      },
      {
        id: '2',
        trade_date: '2026-11-03', // Tue
        pair: 'EURUSD',
        position: 'SELL',
        status: 'CLOSED',
        outcome: 'LOSS',
        net_result: '-300.00',
        r_multiple: '-1.50',
        trading_session: 'LONDON',
        trade_grade: 'D',
        strategy_id: 's2',
        strategy_name: 'Sweep',
        plan_compliance: false,
        entry_confidence: 25,
        emotions_before: ['FOMO'],
        emotions_during: ['FOMO'],
        emotions_after: [],
        mistakes: ['Chased entry'],
      },
      {
        id: '3',
        trade_date: '2026-11-05', // Thu (day after sitting out 2026-11-04)
        pair: 'XAUUSD',
        position: 'BUY',
        status: 'CLOSED',
        outcome: 'WIN',
        net_result: '400.00',
        r_multiple: '2.00',
        trading_session: 'NY_AM',
        trade_grade: 'A',
        strategy_id: 's1',
        strategy_name: 'Silver Bullet',
        plan_compliance: true,
        entry_confidence: 60,
        emotions_before: ['Calm'],
        emotions_during: [],
        emotions_after: [],
        mistakes: [],
      },
      {
        id: '4',
        trade_date: '2026-11-05',
        pair: 'NAS100',
        position: 'SELL',
        status: 'CLOSED',
        outcome: 'MISSED',
        net_result: null,
        r_multiple: null,
      },
    ];

    const journals = [
      {
        id: 'j1',
        journal_date: '2026-11-04',
        is_no_trade_day: true,
        sit_out_assessment: 'Discipline — stayed patient',
        no_trade_reasons: ['No setup showed up', 'Rules kept me out'],
      },
    ];

    const hub = computeTruthAnalyticsHub({
      allTrades: trades,
      journals,
      startingBalance: '10000.00',
      currency: 'USD',
      currencyConflict: false,
    });

    assert.equal(hub.overview.totalClosedTrades, 3);
    assert.equal(hub.overview.missedTradesCount, 1);
    assert.equal(hub.overview.netProfitLoss, 600);
    assert.equal(hub.overview.maxDrawdownAmount, 300);
    assert.equal(hub.equity.equityCurve.length, 4);
    assert.equal(hub.equity.drawdownCurve[2].drawdownAmount, -300);

    assert.equal(hub.disciplineAndPsychology.ruleAdherence.followedRules.netPnl, 900);
    assert.equal(hub.disciplineAndPsychology.ruleAdherence.brokeRules.netPnl, -300);
    assert.equal(hub.disciplineAndPsychology.costliestHabit.netPnl, -300);
    assert.equal(hub.disciplineAndPsychology.convictionBuckets.find((b) => b.key === 'HIGH').winRate, 100);

    assert.equal(hub.edgeBreakdowns.bestWeekday.day, 'Mon');
    assert.equal(hub.edgeBreakdowns.worstWeekday.day, 'Tue');
    assert.equal(hub.edgeBreakdowns.byDirection.LONG.wins, 2);
    assert.equal(hub.edgeBreakdowns.bySymbol[0].symbol, 'XAUUSD');

    assert.equal(hub.noTradeDayIntelligence.totalNoTradeDays, 1);
    assert.equal(hub.noTradeDayIntelligence.assessmentBreakdown.discipline, 1);
    assert.equal(hub.noTradeDayIntelligence.dayAfterSittingOutAvgPnl, 400);
  });
});
