import { AppError } from '../../utils/AppError.js';
import { addMoney, fromScaledBigInt, toScaledBigInt } from '../../utils/money.js';
import {
  buildEquityCurveAndDrawdown,
  buildTradingCalendar,
  computeCoreMetrics,
  computePsychologyAnalytics,
  computeRiskRewardSummary,
  computeTimeAndPairAnalysis,
  evaluateRiskLimits,
} from './analytics.calculator.js';
import { computeTruthAnalyticsHub } from './analytics.hub.js';
import { evaluatePropFirmProgress } from '../propFirms/propFirms.service.js';

function filterAccountsByCategory(accounts, category) {
  if (!category || category === 'ALL') return accounts;
  if (category === 'REAL') {
    return accounts.filter((a) => a.account_type === 'LIVE' || a.account_type === 'DEMO');
  }
  if (category === 'FUNDED') {
    return accounts.filter((a) => a.account_type === 'PROP_FUNDED');
  }
  if (category === 'EVAL') {
    return accounts.filter((a) => a.account_type === 'PROP_CHALLENGE');
  }
  return accounts;
}

export function createAnalyticsService({ repository }) {
  async function resolveScopedAccounts(userId, requestedAccountIds) {
    const accounts = await repository.findAccountsByUser(userId, requestedAccountIds || null);

    if (requestedAccountIds && requestedAccountIds.length > 0) {
      if (accounts.length !== requestedAccountIds.length) {
        throw new AppError('One or more requested trading accounts were not found.', {
          statusCode: 404,
          code: 'ACCOUNT_NOT_FOUND',
        });
      }
      return accounts;
    }

    // In aggregated mode, respect account-level include_in_aggregates flag (Section 3.6)
    return accounts.filter((acc) => acc.include_in_aggregates !== false);
  }

  function sumStartingBalances(accounts) {
    let sum = '0.00';
    for (const acc of accounts) {
      sum = addMoney(sum, acc.starting_balance);
    }
    return sum;
  }

  function summarizeByCurrency(accounts, closedTrades) {
    const currencies = [...new Set(accounts.map((a) => a.currency))];
    if (currencies.length <= 1) {
      const currency = currencies[0] || null;
      const startingBalance = accounts.length > 0 ? sumStartingBalances(accounts) : null;
      return {
        currencyConflict: false,
        currency,
        currencies,
        startingBalance,
        metrics: computeCoreMetrics(closedTrades, { startingBalance }),
        equityAndDrawdown:
          startingBalance !== null
            ? buildEquityCurveAndDrawdown(closedTrades, startingBalance)
            : null,
        byCurrency: null,
      };
    }

    // Never silently add incompatible currencies (BR-012 / Section 5.4)
    const byCurrency = {};
    for (const curr of currencies) {
      const currAccounts = accounts.filter((a) => a.currency === curr);
      const currIds = new Set(currAccounts.map((a) => a.id));
      const currTrades = closedTrades.filter((t) => currIds.has(t.account_id));
      const currStarting = sumStartingBalances(currAccounts);
      byCurrency[curr] = {
        currency: curr,
        accountCount: currAccounts.length,
        metrics: computeCoreMetrics(currTrades, { startingBalance: currStarting }),
        equityAndDrawdown: buildEquityCurveAndDrawdown(currTrades, currStarting),
      };
    }

    // Non-monetary counts can still be summarized across currencies safely
    const countOnly = computeCoreMetrics(closedTrades, { startingBalance: null });
    return {
      currencyConflict: true,
      currency: null,
      currencies,
      startingBalance: null,
      metrics: {
        dataStatus: countOnly.dataStatus,
        totalClosedTrades: countOnly.totalClosedTrades,
        winningTrades: countOnly.winningTrades,
        losingTrades: countOnly.losingTrades,
        breakEvenTrades: countOnly.breakEvenTrades,
        winRate: countOnly.winRate,
        lossRate: countOnly.lossRate,
        netProfitLoss: null,
        grossProfit: null,
        grossLoss: null,
        profitFactor: null,
        averageWin: null,
        averageLoss: null,
        startingBalance: null,
        currentBalance: null,
        note: 'Selected accounts use multiple currencies. Monetary totals are separated by currency per BR-012.',
      },
      equityAndDrawdown: null,
      byCurrency,
    };
  }

  function filterTradesForActivePropPhases(accounts, trades) {
    const propAccountMap = new Map();
    for (const acc of accounts) {
      if (acc.account_type === 'PROP_CHALLENGE' || acc.account_type === 'PROP_FUNDED') {
        const activePhase =
          acc.current_phase || (acc.account_type === 'PROP_FUNDED' ? 'FUNDED' : 'PHASE_1');
        const resetCycle = acc.reset_cycle ?? 1;
        propAccountMap.set(acc.id, { activePhase, resetCycle });
      }
    }
    if (propAccountMap.size === 0) return trades;

    return trades.filter((t) => {
      const ctx = propAccountMap.get(t.account_id);
      if (!ctx) return true;
      const tradePhase = t.account_phase ?? 'PHASE_1';
      const tradeCycle = t.reset_cycle ?? 1;
      return tradePhase === ctx.activePhase && tradeCycle === ctx.resetCycle;
    });
  }

  function computeCurrentWinStreak(closedTrades) {
    const ordered = [...closedTrades]
      .filter((t) => t.status === 'CLOSED' && t.outcome !== 'MISSED')
      .sort((a, b) => {
        const dateA =
          a.trade_date instanceof Date ? a.trade_date.toISOString().slice(0, 10) : String(a.trade_date || '').slice(0, 10);
        const dateB =
          b.trade_date instanceof Date ? b.trade_date.toISOString().slice(0, 10) : String(b.trade_date || '').slice(0, 10);
        const dateCmp = dateB.localeCompare(dateA);
        if (dateCmp !== 0) return dateCmp;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      });

    let streak = 0;
    for (const t of ordered) {
      if (t.outcome === 'WIN') streak += 1;
      else break;
    }
    return streak;
  }

  return {
    async getDashboard(userId, filters) {
      const scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      const effectiveIds = scopedAccounts.map((a) => a.id);

      const rawTrades =
        effectiveIds.length > 0
          ? await repository.findTradesForAnalytics(userId, {
              ...filters,
              accountIds: effectiveIds,
            })
          : [];
      const allTrades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);

      const closedTrades = allTrades.filter((t) => t.status === 'CLOSED');
      const openTradesCount = allTrades.filter((t) => t.status === 'OPEN').length;
      const missedTradesCount = closedTrades.filter((t) => t.outcome === 'MISSED').length;

      const currencySummary = summarizeByCurrency(scopedAccounts, closedTrades);

      // Recent trades (newest 5)
      const recentTrades = [...allTrades]
        .sort((a, b) => String(b.trade_date).localeCompare(String(a.trade_date)))
        .slice(0, 5)
        .map((t) => ({
          id: t.id,
          accountId: t.account_id,
          accountName: t.account_name,
          currency: t.account_currency,
          tradeDate: t.trade_date,
          pair: t.pair,
          position: t.position,
          status: t.status,
          netResult: t.net_result !== null ? fromScaledBigInt(toScaledBigInt(t.net_result), 2) : null,
          outcome: t.outcome,
          strategyName: t.strategy_name ?? null,
        }));

      let riskStatus = null;
      if (scopedAccounts.length === 1 && currencySummary.equityAndDrawdown) {
        const riskSettings = await repository.findRiskSettingsByAccount(scopedAccounts[0].id, userId);
        riskStatus = evaluateRiskLimits({
          allTrades,
          riskSettings,
          drawdownStats: currencySummary.equityAndDrawdown,
        });
      }

      // Daily performance breakdown (chronological)
      const dailyMap = new Map();
      for (const t of closedTrades) {
        const d = t.trade_date instanceof Date ? t.trade_date.toISOString().slice(0, 10) : String(t.trade_date).slice(0, 10);
        if (!dailyMap.has(d)) dailyMap.set(d, []);
        dailyMap.get(d).push(t);
      }
      const dailyPerformance = [...dailyMap.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, list]) => {
          const m = computeCoreMetrics(list);
          return {
            date,
            tradeCount: m.totalClosedTrades,
            wins: m.winningTrades,
            losses: m.losingTrades,
            netProfitLoss: currencySummary.currencyConflict ? null : m.netProfitLoss,
          };
        });

      // Strategy breakdown summary
      const stratMap = new Map();
      for (const t of closedTrades) {
        const key = t.strategy_id || 'UNASSIGNED';
        if (!stratMap.has(key)) {
          stratMap.set(key, {
            strategyId: t.strategy_id || null,
            strategyName: t.strategy_name || 'Unassigned',
            trades: [],
          });
        }
        stratMap.get(key).trades.push(t);
      }
      const strategyBreakdown = [...stratMap.values()].map((g) => {
        const m = computeCoreMetrics(g.trades);
        return {
          strategyId: g.strategyId,
          strategyName: g.strategyName,
          totalTrades: m.totalClosedTrades,
          winningTrades: m.winningTrades,
          losingTrades: m.losingTrades,
          winRate: m.winRate,
          netProfitLoss: currencySummary.currencyConflict ? null : m.netProfitLoss,
          profitFactor: currencySummary.currencyConflict ? null : m.profitFactor,
        };
      });

      const m = currencySummary.metrics;
      return {
        scope: scopedAccounts.length === 1 ? 'INDIVIDUAL_ACCOUNT' : 'AGGREGATED',
        accountCount: scopedAccounts.length,
        currencyConflict: currencySummary.currencyConflict,
        currency: currencySummary.currency,
        currencies: currencySummary.currencies,
        startingBalance: m.startingBalance,
        currentBalance: m.currentBalance,
        netProfitLoss: m.netProfitLoss,
        grossProfit: m.grossProfit,
        grossLoss: m.grossLoss,
        totalTrades: m.totalClosedTrades,
        totalClosedTrades: m.totalClosedTrades,
        totalActiveTrades: allTrades.length,
        totalJournaledTrades: rawTrades.length,
        openTradesCount,
        missedTradesCount,
        winningTrades: m.winningTrades,
        losingTrades: m.losingTrades,
        breakEvenTrades: m.breakEvenTrades,
        winRate: m.winRate,
        lossRate: m.lossRate,
        profitFactor: m.profitFactor,
        profitFactorStatus: m.profitFactorStatus ?? null,
        averageWin: m.averageWin,
        averageLoss: m.averageLoss,
        bestTrade: m.bestTrade ?? null,
        worstTrade: m.worstTrade ?? null,
        currentWinStreak: computeCurrentWinStreak(closedTrades),
        metrics: m,
        equityCurve: currencySummary.equityAndDrawdown?.equityCurve ?? null,
        dailyPerformance,
        strategyBreakdown,
        drawdown: currencySummary.equityAndDrawdown
          ? {
              drawdownBasis: currencySummary.equityAndDrawdown.drawdownBasis,
              maxDrawdownAmount: currencySummary.equityAndDrawdown.maxDrawdownAmount,
              maxDrawdownPercent: currencySummary.equityAndDrawdown.maxDrawdownPercent,
              averageDrawdownAmount: currencySummary.equityAndDrawdown.averageDrawdownAmount,
              maxConsecutiveLosses: currencySummary.equityAndDrawdown.maxConsecutiveLosses,
            }
          : null,
        byCurrency: currencySummary.byCurrency,
        recentTrades,
        riskStatus,
      };
    },

    async getPerformanceAnalytics(userId, filters) {
      const scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      const effectiveIds = scopedAccounts.map((a) => a.id);

      const rawTrades =
        effectiveIds.length > 0
          ? await repository.findTradesForAnalytics(userId, {
              ...filters,
              accountIds: effectiveIds,
            })
          : [];
      const allTrades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);

      const closedTrades = allTrades.filter((t) => t.status === 'CLOSED');
      const currencySummary = summarizeByCurrency(scopedAccounts, closedTrades);

      return {
        currencyConflict: currencySummary.currencyConflict,
        currency: currencySummary.currency,
        currencies: currencySummary.currencies,
        metrics: currencySummary.metrics,
        byCurrency: currencySummary.byCurrency,
        timeAnalysis: computeTimeAndPairAnalysis(closedTrades),
      };
    },

    async getStrategyComparison(userId, filters) {
      const scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      const effectiveIds = scopedAccounts.map((a) => a.id);
      const rawTrades =
        effectiveIds.length > 0
          ? await repository.findTradesForAnalytics(userId, {
              ...filters,
              accountIds: effectiveIds,
            })
          : [];
      const allTrades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);

      const closedTrades = allTrades.filter((t) => t.status === 'CLOSED');
      const grouped = new Map();

      for (const t of closedTrades) {
        const key = t.strategy_id || 'UNASSIGNED';
        if (!grouped.has(key)) {
          grouped.set(key, {
            strategyId: t.strategy_id || null,
            strategyName: t.strategy_name || 'Unassigned',
            trades: [],
          });
        }
        grouped.get(key).trades.push(t);
      }

      const currencies = [...new Set(scopedAccounts.map((a) => a.currency))];
      const hasMixedCurrencies = currencies.length > 1;

      const strategies = [...grouped.values()].map((group) => {
        const metrics = computeCoreMetrics(group.trades);
        return {
          strategyId: group.strategyId,
          strategyName: group.strategyName,
          currency: hasMixedCurrencies ? null : currencies[0] || null,
          ...metrics,
          ...(hasMixedCurrencies
            ? {
                netProfitLoss: null,
                grossProfit: null,
                grossLoss: null,
                averageWin: null,
                averageLoss: null,
              }
            : {}),
        };
      });

      return {
        currencyConflict: hasMixedCurrencies,
        currencies,
        strategies,
      };
    },

    async getPsychologyAnalytics(userId, filters) {
      const scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      const effectiveIds = scopedAccounts.map((a) => a.id);
      const rawTrades =
        effectiveIds.length > 0
          ? await repository.findTradesForAnalytics(userId, {
              ...filters,
              accountIds: effectiveIds,
            })
          : [];
      const allTrades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);

      const closedTrades = allTrades.filter((t) => t.status === 'CLOSED' && t.outcome !== 'MISSED');
      return {
        totalClosedTradesAnalyzed: closedTrades.length,
        ...computePsychologyAnalytics(closedTrades),
      };
    },

    async compareAccounts(userId, filters) {
      const accounts = await resolveScopedAccounts(userId, filters.accountIds);
      const comparisons = [];

      for (const acc of accounts) {
        const rawTrades = await repository.findTradesForAnalytics(userId, {
          ...filters,
          accountIds: [acc.id],
        });
        const accTrades = filterTradesForActivePropPhases([acc], rawTrades);
        const closedTrades = accTrades.filter((t) => t.status === 'CLOSED');
        const metrics = computeCoreMetrics(closedTrades, {
          startingBalance: acc.starting_balance,
        });
        const dd = buildEquityCurveAndDrawdown(closedTrades, acc.starting_balance);

        comparisons.push({
          accountId: acc.id,
          accountName: acc.name,
          accountType: acc.account_type,
          status: acc.status,
          currency: acc.currency,
          ...metrics,
          maxDrawdownAmount: dd.maxDrawdownAmount,
          maxDrawdownPercent: dd.maxDrawdownPercent,
        });
      }

      return { accounts: comparisons };
    },

    async getRiskAnalytics(userId, filters) {
      if (!filters.accountIds || filters.accountIds.length !== 1) {
        throw new AppError('Risk analytics requires a single accountId query parameter.', {
          statusCode: 400,
          code: 'ACCOUNT_ID_REQUIRED',
        });
      }

      const [account] = await resolveScopedAccounts(userId, filters.accountIds);
      const rawTrades = await repository.findTradesForAnalytics(userId, {
        ...filters,
        accountIds: [account.id],
      });
      const allTrades = filterTradesForActivePropPhases([account], rawTrades);
      const closedTrades = allTrades.filter((t) => t.status === 'CLOSED');
      const riskSettings = await repository.findRiskSettingsByAccount(account.id, userId);

      const drawdownStats = buildEquityCurveAndDrawdown(closedTrades, account.starting_balance);
      const riskRewardSummary = computeRiskRewardSummary(closedTrades);
      const monitoring = evaluateRiskLimits({
        allTrades,
        riskSettings,
        drawdownStats,
      });

      return {
        accountId: account.id,
        accountName: account.name,
        currency: account.currency,
        maxDrawdownAmount: drawdownStats.maxDrawdownAmount,
        maxDrawdownPercent: drawdownStats.maxDrawdownPercent,
        currentDrawdown: drawdownStats.currentDrawdownAmount,
        maxConsecutiveLosses: drawdownStats.maxConsecutiveLosses,
        currentConsecutiveLosses: drawdownStats.currentConsecutiveLosses,
        dailyLossAnalysis: monitoring.dailyLossAnalysis,
        weeklyLossAnalysis: monitoring.weeklyLossAnalysis,
        drawdown: {
          drawdownBasis: drawdownStats.drawdownBasis,
          maxDrawdownAmount: drawdownStats.maxDrawdownAmount,
          maxDrawdownPercent: drawdownStats.maxDrawdownPercent,
          averageDrawdownAmount: drawdownStats.averageDrawdownAmount,
          currentDrawdownAmount: drawdownStats.currentDrawdownAmount,
          maxConsecutiveLosses: drawdownStats.maxConsecutiveLosses,
          currentConsecutiveLosses: drawdownStats.currentConsecutiveLosses,
        },
        riskReward: riskRewardSummary,
        riskRewardSummary,
        monitoring,
      };
    },

    async getPropFirmAnalytics(userId, filters) {
      const targetAccountId =
        filters.accountIds && filters.accountIds.length === 1 ? filters.accountIds[0] : null;
      const propAccounts = await repository.findPropFirmEvaluations(userId, targetAccountId);
      if (targetAccountId && propAccounts.length === 0) {
        throw new AppError('Prop firm account evaluation not found.', {
          statusCode: 404,
          code: 'PROP_EVALUATION_NOT_FOUND',
        });
      }

      const evaluations = [];
      for (const row of propAccounts) {
        const trades = await repository.findTradesForAnalytics(userId, {
          accountIds: [row.account_id],
        });
        const ev = evaluatePropFirmProgress(row, trades);
        evaluations.push({
          ...ev,
          profitTargetProgress: ev.progress.profitTargetProgressPercent,
          dailyDrawdownUsed: ev.progress.worstDailyLoss,
          overallDrawdownUsed: ev.progress.maxOverallDrawdownRecorded,
          tradingDaysCompleted: ev.progress.tradingDaysCompleted,
          minTradingDaysRemaining: ev.progress.remainingMinTradingDays,
          ruleCompliance: ev.progress.ruleComplianceStatus,
          evaluationStage: ev.rules?.evaluationStage ?? null,
        });
      }

      return { evaluations };
    },

    async getTradingCalendar(userId, filters) {
      const scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      const effectiveIds = scopedAccounts.map((a) => a.id);

      const currencies = [...new Set(scopedAccounts.map((a) => a.currency))];
      if (currencies.length > 1) {
        throw new AppError(
          'Aggregated calendar cannot combine accounts with different currencies without conversion. Filter by a single account or currency.',
          {
            statusCode: 400,
            code: 'CURRENCY_CONFLICT',
            details: { currencies },
          }
        );
      }

      const [calYearNum, calMonthNum] = filters.month.split('-').map(Number);
      const lastDayOfMonth = new Date(Date.UTC(calYearNum, calMonthNum, 0)).getUTCDate();
      const monthEndDate = `${filters.month}-${String(lastDayOfMonth).padStart(2, '0')}`;

      const [rawTrades, journals] =
        effectiveIds.length > 0
          ? await Promise.all([
              repository.findTradesForAnalytics(userId, {
                accountIds: effectiveIds,
                startDate: `${filters.month}-01`,
                endDate: monthEndDate,
              }),
              repository.findJournalsByMonth(userId, {
                month: filters.month,
                accountIds: effectiveIds,
              }),
            ])
          : [[], []];

      const trades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);
      const closedTrades = trades.filter((t) => t.status === 'CLOSED');
      return buildTradingCalendar({
        month: filters.month,
        closedTrades,
        journals,
        currency: currencies[0] || null,
      });
    },

    async getTruthAnalyticsHub(userId, filters = {}) {
      let scopedAccounts = await resolveScopedAccounts(userId, filters.accountIds);
      scopedAccounts = filterAccountsByCategory(scopedAccounts, filters.category);

      const effectiveIds = scopedAccounts.map((a) => a.id);
      const currencies = [...new Set(scopedAccounts.map((a) => a.currency))];
      const currencyConflict = currencies.length > 1;
      const currency = currencyConflict ? null : currencies[0] || 'USD';
      const startingBalance =
        !currencyConflict && scopedAccounts.length > 0 ? sumStartingBalances(scopedAccounts) : '0.00';

      const [rawTrades, journals] =
        effectiveIds.length > 0
          ? await Promise.all([
              repository.findTradesForAnalytics(userId, {
                ...filters,
                accountIds: effectiveIds,
              }),
              typeof repository.findJournalsForAnalytics === 'function'
                ? repository.findJournalsForAnalytics(userId, {
                    accountIds: effectiveIds,
                    startDate: filters.startDate || null,
                    endDate: filters.endDate || null,
                  })
                : Promise.resolve([]),
            ])
          : [[], []];

      const scopedTrades = filterTradesForActivePropPhases(scopedAccounts, rawTrades);

      return computeTruthAnalyticsHub({
        allTrades: scopedTrades,
        journals,
        startingBalance,
        currency,
        currencyConflict,
      });
    },
  };
}
