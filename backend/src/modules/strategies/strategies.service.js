import { AppError } from '../../utils/AppError.js';
import {
  calculateMoneyRatio,
  calculatePercentage,
  divideMoneyByCount,
  fromScaledBigInt,
  toScaledBigInt,
} from '../../utils/money.js';

export function formatStrategy(row) {
  const totalClosedTrades = row.total_closed_trades ?? 0;
  const winningTrades = row.winning_trades ?? 0;
  const losingTrades = row.losing_trades ?? 0;
  const breakEvenTrades = row.break_even_trades ?? 0;

  const grossProfit = fromScaledBigInt(toScaledBigInt(row.gross_profit ?? '0'), 2);
  const grossLoss = fromScaledBigInt(toScaledBigInt(row.gross_loss ?? '0'), 2);
  const netProfitLoss = fromScaledBigInt(toScaledBigInt(row.net_profit_loss ?? '0'), 2);

  // Per SRS Section 17.2-17.6 & 17.10: do not fabricate ratios when denominator is 0
  const winRate = calculatePercentage(winningTrades, totalClosedTrades, 2);
  const profitFactor = calculateMoneyRatio(grossProfit, grossLoss, 2);
  const averageWin = divideMoneyByCount(grossProfit, winningTrades);
  const averageLoss = divideMoneyByCount(grossLoss, losingTrades);

  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    tradingRules: row.trading_rules ?? null,
    entryConditions: row.entry_conditions ?? null,
    exitConditions: row.exit_conditions ?? null,
    riskManagementRules: row.risk_management_rules ?? null,
    applicablePairs: row.applicable_pairs || [],
    applicableSessions: row.applicable_sessions || [],
    status: row.status,
    deletedAt: row.deleted_at ?? null,
    analytics: {
      totalTrades: totalClosedTrades,
      totalClosedTrades,
      winningTrades,
      losingTrades,
      breakEvenTrades,
      winRate,
      netProfitLoss,
      grossProfit,
      grossLoss,
      profitFactor,
      averageWin,
      averageLoss,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createStrategiesService({ repository }) {
  return {
    async createStrategy(userId, input) {
      const created = await repository.createStrategy(userId, input);
      return formatStrategy(created);
    },

    async listStrategies(userId, filters) {
      const rows = await repository.findAllByUser(userId, filters);
      return rows.map(formatStrategy);
    },

    async getStrategy(userId, strategyId) {
      const row = await repository.findByIdAndUser(strategyId, userId);
      if (!row) {
        throw new AppError('Trading strategy not found.', {
          statusCode: 404,
          code: 'STRATEGY_NOT_FOUND',
        });
      }
      return formatStrategy(row);
    },

    async updateStrategy(userId, strategyId, updates) {
      const updated = await repository.updateByIdAndUser(strategyId, userId, updates);
      if (!updated) {
        throw new AppError('Trading strategy not found.', {
          statusCode: 404,
          code: 'STRATEGY_NOT_FOUND',
        });
      }
      return formatStrategy(updated);
    },

    async archiveStrategy(userId, strategyId) {
      return this.updateStrategy(userId, strategyId, { status: 'ARCHIVED' });
    },

    async deleteStrategy(userId, strategyId) {
      const deleted = await repository.deleteByIdAndUser(strategyId, userId);
      if (!deleted) {
        throw new AppError('Trading strategy not found.', {
          statusCode: 404,
          code: 'STRATEGY_NOT_FOUND',
        });
      }
      return { deletedId: deleted.id };
    },
  };
}
