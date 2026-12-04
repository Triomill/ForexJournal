import { AppError } from '../../utils/AppError.js';
import {
  buildCommandCenterPayload,
  buildMonthlyReturnHeatmap,
  evaluatePersonalAccount,
  formatCashflowRow,
} from './liveAccounts.calculator.js';

export function createLiveAccountsService({ repository }) {
  async function requirePersonalAccountRow(userId, accountId) {
    const rows = await repository.findPersonalAccounts(userId, accountId);
    if (!rows[0]) {
      throw new AppError('Personal Live or Demo account not found.', {
        statusCode: 404,
        code: 'PERSONAL_ACCOUNT_NOT_FOUND',
      });
    }
    return rows[0];
  }

  async function buildCockpitForAccountRow(userId, row) {
    const [trades, cashflowRows] = await Promise.all([
      repository.findTradesForPersonalAccounts(userId, [row.account_id]),
      repository.findCashflowsByUser(userId, row.account_id),
    ]);

    const evaluated = evaluatePersonalAccount(row, trades, cashflowRows);
    const closedTrades = trades.filter(
      (t) => t.status === 'CLOSED' && t.outcome !== 'MISSED' && t.net_result !== null
    );
    const monthlyHeatmap = buildMonthlyReturnHeatmap(
      closedTrades,
      evaluated.cashflowsSummary.totalDeposited || Number(evaluated.startingBalance)
    );

    const activeMonths = monthlyHeatmap.reduce((acc, yr) => {
      const mCount = Object.values(yr.months).filter((m) => m.tradesCount > 0).length;
      return acc + mCount;
    }, 0);
    const totalMonthsReturn = monthlyHeatmap.reduce((acc, yr) => acc + yr.ytdReturnPercent, 0);
    const avgMonthlyReturnPercent =
      activeMonths > 0 ? Math.round((totalMonthsReturn / activeMonths) * 100) / 100 : 4;
    const avgMonthlyTrades =
      activeMonths > 0 ? Math.max(1, Math.round(closedTrades.length / activeMonths)) : 12;

    const { _timelineSeries, ...cleanAccount } = evaluated;

    return {
      account: cleanAccount,
      cashflows: cashflowRows.map(formatCashflowRow),
      equityVsDepositsSeries: _timelineSeries,
      monthlyHeatmap,
      simulatorDefaults: {
        currentBalance: Number(cleanAccount.currentBalance),
        avgMonthlyReturnPercent,
        avgMonthlyTrades,
        defaultRiskPercent: cleanAccount.drawdownAndHealth.positionSizing.riskPerTradePercent ?? 1,
      },
    };
  }

  return {
    async getCommandCenter(userId, { scope = 'ALL_PERSONAL', includeArchived = false } = {}) {
      const allPersonalRows = await repository.findPersonalAccounts(userId);
      const visibleRows = allPersonalRows.filter((row) => {
        if (!includeArchived && row.account_status === 'ARCHIVED') return false;
        if (scope === 'LIVE') return row.account_type === 'LIVE';
        if (scope === 'DEMO') return row.account_type === 'DEMO';
        return true;
      });

      const allIds = allPersonalRows.map((r) => r.account_id);
      const [allTrades, allCashflows] = await Promise.all([
        allIds.length > 0 ? repository.findTradesForPersonalAccounts(userId, allIds) : [],
        repository.findCashflowsByUser(userId),
      ]);

      const tradesByAccount = new Map();
      for (const t of allTrades) {
        if (!tradesByAccount.has(t.account_id)) tradesByAccount.set(t.account_id, []);
        tradesByAccount.get(t.account_id).push(t);
      }

      const cashflowsByAccount = new Map();
      for (const cf of allCashflows) {
        if (!cashflowsByAccount.has(cf.account_id)) cashflowsByAccount.set(cf.account_id, []);
        cashflowsByAccount.get(cf.account_id).push(cf);
      }

      const evaluatedVisible = visibleRows.map((row) =>
        evaluatePersonalAccount(
          row,
          tradesByAccount.get(row.account_id) || [],
          cashflowsByAccount.get(row.account_id) || []
        )
      );

      const allEvaluatedForDemoLive = allPersonalRows
        .filter((r) => includeArchived || r.account_status !== 'ARCHIVED')
        .map((row) =>
          evaluatePersonalAccount(
            row,
            tradesByAccount.get(row.account_id) || [],
            cashflowsByAccount.get(row.account_id) || []
          )
        );

      const payload = buildCommandCenterPayload({
        evaluatedAccounts: evaluatedVisible,
        rawAccountRows: visibleRows,
        tradesByAccount,
        cashflowsByAccount,
      });

      const fullPayload = buildCommandCenterPayload({
        evaluatedAccounts: allEvaluatedForDemoLive,
        rawAccountRows: allPersonalRows,
        tradesByAccount,
        cashflowsByAccount,
      });

      return {
        ...payload,
        demoVsLiveComparison: fullPayload.demoVsLiveComparison,
      };
    },

    async getCockpit(userId, accountId) {
      const row = await requirePersonalAccountRow(userId, accountId);
      return buildCockpitForAccountRow(userId, row);
    },

    async createCashflow(userId, accountId, input) {
      const row = await requirePersonalAccountRow(userId, accountId);
      const created = await repository.createCashflow(userId, {
        accountId,
        ...input,
      });
      const hydrated = await repository.findCashflowByIdAndUser(created.id, userId);
      const cockpit = await buildCockpitForAccountRow(userId, row);

      return {
        cashflow: formatCashflowRow(hydrated || created),
        account: cockpit.account,
        cockpit,
      };
    },

    async deleteCashflow(userId, cashflowId) {
      const deleted = await repository.deleteCashflowByIdAndUser(cashflowId, userId);
      if (!deleted) {
        throw new AppError('Cashflow record not found.', {
          statusCode: 404,
          code: 'CASHFLOW_NOT_FOUND',
        });
      }

      const row = await requirePersonalAccountRow(userId, deleted.account_id);
      const cockpit = await buildCockpitForAccountRow(userId, row);

      return {
        deletedId: deleted.id,
        account: cockpit.account,
        cockpit,
      };
    },

    async updateGoal(userId, accountId, { targetBalance }) {
      await requirePersonalAccountRow(userId, accountId);
      const updated = await repository.updateTargetBalance(accountId, userId, targetBalance);
      if (!updated) {
        throw new AppError('Personal Live or Demo account not found.', {
          statusCode: 404,
          code: 'PERSONAL_ACCOUNT_NOT_FOUND',
        });
      }

      const refreshedRow = await requirePersonalAccountRow(userId, accountId);
      const cockpit = await buildCockpitForAccountRow(userId, refreshedRow);

      return {
        account: cockpit.account,
        goalProgress: cockpit.account.goalProgress,
      };
    },
  };
}
