import { AppError } from '../../utils/AppError.js';
import {
  addMoney,
  fromScaledBigInt,
  normalizeDecimalInput,
  toScaledBigInt,
} from '../../utils/money.js';

function formatDecimalOrNull(val) {
  if (val === null || val === undefined) return null;
  return fromScaledBigInt(toScaledBigInt(val), 2);
}

const EMPTY_RISK_SETTINGS = {
  maxRiskPerTradePercent: null,
  maxRiskPerTradeAmount: null,
  maxDailyLossAmount: null,
  maxDailyLossPercent: null,
  maxWeeklyLossAmount: null,
  maxOverallDrawdownAmount: null,
  maxOverallDrawdownPercent: null,
  maxTradesPerDay: null,
  maxConsecutiveLosses: null,
  minRiskRewardTarget: null,
};

export function formatRiskSettings(row) {
  if (!row) return null;
  return {
    id: row.id,
    accountId: row.account_id,
    maxRiskPerTradePercent: formatDecimalOrNull(row.max_risk_per_trade_percent),
    maxRiskPerTradeAmount: formatDecimalOrNull(row.max_risk_per_trade_amount),
    maxDailyLossAmount: formatDecimalOrNull(row.max_daily_loss_amount),
    maxDailyLossPercent: formatDecimalOrNull(row.max_daily_loss_percent),
    maxWeeklyLossAmount: formatDecimalOrNull(row.max_weekly_loss_amount),
    maxOverallDrawdownAmount: formatDecimalOrNull(
      row.max_overall_drawdown_amount ?? row.rs_max_overall_drawdown_amount
    ),
    maxOverallDrawdownPercent: formatDecimalOrNull(
      row.max_overall_drawdown_percent ?? row.rs_max_overall_drawdown_percent
    ),
    maxTradesPerDay: row.max_trades_per_day ?? null,
    maxConsecutiveLosses: row.max_consecutive_losses ?? null,
    minRiskRewardTarget: formatDecimalOrNull(row.min_risk_reward_target),
    updatedAt: row.updated_at ?? row.rs_updated_at ?? null,
  };
}

export function formatPropFirmRules(row) {
  if (!row) return null;
  return {
    id: row.id,
    accountId: row.account_id,
    propFirmName: row.prop_firm_name,
    challengeType: row.challenge_type ?? null,
    planName: row.plan_name ?? null,
    evaluationStage: row.evaluation_stage,
    currentPhase:
      row.current_phase ||
      (row.evaluation_stage === 'FUNDED'
        ? 'FUNDED'
        : row.evaluation_stage === 'PHASE_2' || row.evaluation_stage === 'VERIFICATION'
          ? 'PHASE_2'
          : 'PHASE_1'),
    resetCycle: row.reset_cycle ?? 1,
    failureReason: row.failure_reason ?? null,
    phaseHistory: Array.isArray(row.phase_history) ? row.phase_history : [],
    drawdownType: row.drawdown_type || 'STATIC',
    consistencyRulePercent:
      row.consistency_rule_percent !== null && row.consistency_rule_percent !== undefined
        ? formatDecimalOrNull(row.consistency_rule_percent)
        : '0.00',
    profitTargetAmount: formatDecimalOrNull(row.profit_target_amount),
    phase1TargetAmount: formatDecimalOrNull(row.phase1_target_amount),
    phase2TargetAmount: formatDecimalOrNull(row.phase2_target_amount),
    accountFeeAmount: formatDecimalOrNull(row.account_fee_amount),
    profitSplitPercent: formatDecimalOrNull(row.profit_split_percent),
    profitTargetPercent: formatDecimalOrNull(row.profit_target_percent),
    dailyDrawdownLimitAmount: formatDecimalOrNull(row.daily_drawdown_limit_amount),
    dailyDrawdownLimitPercent: formatDecimalOrNull(row.daily_drawdown_limit_percent),
    maxOverallDrawdownAmount: formatDecimalOrNull(
      row.max_overall_drawdown_amount ?? row.pf_max_overall_drawdown_amount
    ),
    maxOverallDrawdownPercent: formatDecimalOrNull(
      row.max_overall_drawdown_percent ?? row.pf_max_overall_drawdown_percent
    ),
    drawdownBasis: row.drawdown_basis,
    minTradingDays: row.min_trading_days ?? null,
    maxTradingDays: row.max_trading_days ?? null,
    startedAt: row.started_at ?? null,
    endedAt: row.ended_at ?? null,
    updatedAt: row.updated_at ?? row.pf_updated_at ?? null,
  };
}

export function formatAccount(row) {
  const startingBalance = fromScaledBigInt(toScaledBigInt(row.starting_balance), 2);
  const netProfitLoss = fromScaledBigInt(toScaledBigInt(row.net_profit_loss ?? '0'), 2);
  const lifetimeNetProfitLoss = fromScaledBigInt(
    toScaledBigInt(row.lifetime_net_profit_loss ?? row.net_profit_loss ?? '0'),
    2
  );
  const totalDeposits = fromScaledBigInt(toScaledBigInt(row.total_deposits ?? '0'), 2);
  const totalWithdrawals = fromScaledBigInt(toScaledBigInt(row.total_withdrawals ?? '0'), 2);
  const netCashflow = fromScaledBigInt(toScaledBigInt(row.net_cash_flow ?? '0'), 2);
  const currentBalance = addMoney(addMoney(startingBalance, netProfitLoss), netCashflow);
  const targetBalance = formatDecimalOrNull(row.target_balance);

  const riskSettings = row.rs_id
    ? formatRiskSettings({
        id: row.rs_id,
        account_id: row.id,
        max_risk_per_trade_percent: row.max_risk_per_trade_percent,
        max_risk_per_trade_amount: row.max_risk_per_trade_amount,
        max_daily_loss_amount: row.max_daily_loss_amount,
        max_daily_loss_percent: row.max_daily_loss_percent,
        max_weekly_loss_amount: row.max_weekly_loss_amount,
        max_overall_drawdown_amount: row.rs_max_overall_drawdown_amount,
        max_overall_drawdown_percent: row.rs_max_overall_drawdown_percent,
        max_trades_per_day: row.max_trades_per_day,
        max_consecutive_losses: row.max_consecutive_losses,
        min_risk_reward_target: row.min_risk_reward_target,
        updated_at: row.rs_updated_at,
      })
    : null;

  const propFirmRules = row.pf_id
    ? formatPropFirmRules({
        id: row.pf_id,
        account_id: row.id,
        prop_firm_name: row.prop_firm_name,
        challenge_type: row.challenge_type,
        plan_name: row.plan_name,
        evaluation_stage: row.evaluation_stage,
        current_phase: row.current_phase,
        reset_cycle: row.reset_cycle,
        failure_reason: row.failure_reason,
        phase_history: row.phase_history,
        drawdown_type: row.drawdown_type,
        consistency_rule_percent: row.consistency_rule_percent,
        profit_target_amount: row.profit_target_amount,
        phase1_target_amount: row.phase1_target_amount,
        phase2_target_amount: row.phase2_target_amount,
        account_fee_amount: row.account_fee_amount,
        profit_split_percent: row.profit_split_percent,
        profit_target_percent: row.profit_target_percent,
        daily_drawdown_limit_amount: row.daily_drawdown_limit_amount,
        daily_drawdown_limit_percent: row.daily_drawdown_limit_percent,
        max_overall_drawdown_amount: row.pf_max_overall_drawdown_amount,
        max_overall_drawdown_percent: row.pf_max_overall_drawdown_percent,
        drawdown_basis: row.drawdown_basis,
        min_trading_days: row.min_trading_days,
        max_trading_days: row.max_trading_days,
        started_at: row.started_at,
        ended_at: row.ended_at,
        updated_at: row.pf_updated_at,
      })
    : null;

  return {
    id: row.id,
    accountName: row.name,
    accountType: row.account_type,
    brokerOrFirmName: row.broker_or_firm ?? null,
    connectionMethod: row.connection_method || 'MANUAL',
    marketCategory: row.market_category ?? null,
    mt5Login: row.mt5_login ?? null,
    mt5Server: row.mt5_server ?? null,
    startingBalance,
    targetBalance,
    currentBalance,
    netProfitLoss,
    lifetimeNetProfitLoss,
    totalDeposits,
    totalWithdrawals,
    netCashflow,
    totalClosedTrades: row.total_closed_trades ?? 0,
    lifetimeClosedTrades: row.lifetime_closed_trades ?? row.total_closed_trades ?? 0,
    openTradesCount: row.open_trades_count ?? 0,
    currency: row.currency,
    status: row.status,
    notes: row.notes ?? null,
    includeInAggregates: row.include_in_aggregates,
    riskSettings,
    propFirmRules,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isPropAccount(accountType) {
  return accountType === 'PROP_CHALLENGE' || accountType === 'PROP_FUNDED';
}

export function createAccountsService({
  repository,
  propRefereeService = null,
  propLedgerRepository = null,
}) {
  async function requireOwnedAccount(accountId, userId, client = null) {
    const account = await repository.findByIdAndUser(accountId, userId, client);
    if (!account) {
      throw new AppError('Trading account not found.', {
        statusCode: 404,
        code: 'ACCOUNT_NOT_FOUND',
      });
    }
    return account;
  }

  return {
    async createAccount(userId, input) {
      const createdId = await repository.withTransaction(async (client) => {
        const account = await repository.createAccount(userId, input, client);

        // Always create the 1:1 risk_settings row atomically (omitted limits stay NULL per BR-006)
        await repository.upsertRiskSettings(
          account.id,
          userId,
          input.riskSettings || EMPTY_RISK_SETTINGS,
          client
        );

        // Create 1:1 prop_firm_rules row if provided or when creating a prop account
        if (input.propFirmRules) {
          const rulesPayload =
            input.accountType === 'PROP_FUNDED' && !input.propFirmRules.currentPhase
              ? { ...input.propFirmRules, currentPhase: 'FUNDED' }
              : input.propFirmRules;
          await repository.upsertPropFirmRules(account.id, userId, rulesPayload, client);

          if (
            propLedgerRepository &&
            typeof propLedgerRepository.isAvailable === 'function' &&
            propLedgerRepository.isAvailable() &&
            rulesPayload.accountFeeAmount !== null &&
            rulesPayload.accountFeeAmount !== undefined &&
            Number(rulesPayload.accountFeeAmount) > 0
          ) {
            await propLedgerRepository.createExpense(
              userId,
              {
                accountId: account.id,
                firmName:
                  rulesPayload.propFirmName || input.brokerOrFirmName || input.accountName,
                expenseType: 'CHALLENGE_FEE',
                amount: rulesPayload.accountFeeAmount,
                expenseDate: rulesPayload.startedAt || null,
                notes: 'Initial evaluation / account fee',
              },
              client
            );
          }
        } else if (isPropAccount(input.accountType)) {
          await repository.upsertPropFirmRules(
            account.id,
            userId,
            {
              propFirmName: input.brokerOrFirmName || input.accountName,
              challengeType: null,
              planName: null,
              evaluationStage: input.accountType === 'PROP_FUNDED' ? 'FUNDED' : 'EVALUATION',
              currentPhase: input.accountType === 'PROP_FUNDED' ? 'FUNDED' : 'PHASE_1',
              drawdownType: 'STATIC',
              consistencyRulePercent: '0',
              profitTargetAmount: null,
              phase1TargetAmount: null,
              phase2TargetAmount: null,
              accountFeeAmount: null,
              profitSplitPercent: null,
              profitTargetPercent: null,
              dailyDrawdownLimitAmount: null,
              dailyDrawdownLimitPercent: null,
              maxOverallDrawdownAmount: null,
              maxOverallDrawdownPercent: null,
              drawdownBasis: 'BALANCE',
              minTradingDays: null,
              maxTradingDays: null,
              startedAt: null,
              endedAt: null,
            },
            client
          );
        }

        return account.id;
      });

      const fullRow = await requireOwnedAccount(createdId, userId);
      return formatAccount(fullRow);
    },

    async listAccounts(userId, filters) {
      const rows = await repository.findAllByUser(userId, filters);
      return rows.map(formatAccount);
    },

    async getAccount(userId, accountId) {
      const row = await requireOwnedAccount(accountId, userId);
      return formatAccount(row);
    },

    async updateAccount(userId, accountId, updates) {
      await repository.withTransaction(async (client) => {
        const existing = await requireOwnedAccount(accountId, userId, client);
        const effectiveType = updates.accountType || existing.account_type;

        if (updates.propFirmRules && !isPropAccount(effectiveType)) {
          throw new AppError(
            'Prop firm rules can only be configured for PROP_CHALLENGE or PROP_FUNDED accounts.',
            {
              statusCode: 400,
              code: 'INVALID_ACCOUNT_TYPE_FOR_PROP_RULES',
            }
          );
        }

        await repository.updateByIdAndUser(accountId, userId, updates, client);

        if (updates.riskSettings) {
          await repository.upsertRiskSettings(accountId, userId, updates.riskSettings, client);
        }

        if (updates.propFirmRules) {
          await repository.upsertPropFirmRules(accountId, userId, updates.propFirmRules, client);
        }
      });

      const fullRow = await requireOwnedAccount(accountId, userId);
      return formatAccount(fullRow);
    },

    async archiveAccount(userId, accountId) {
      return this.updateAccount(userId, accountId, { status: 'ARCHIVED' });
    },

    async deleteAccount(userId, accountId, { confirmDeleteTrades = false } = {}) {
      await requireOwnedAccount(accountId, userId);

      const tradeCount = await repository.countAccountTrades(accountId, userId);
      if (tradeCount > 0 && !confirmDeleteTrades) {
        throw new AppError(
          'This account has existing recorded trades. Archive it instead, or confirm deletion with confirmDeleteTrades=true.',
          {
            statusCode: 409,
            code: 'ACCOUNT_HAS_TRADES',
            details: { tradeCount },
          }
        );
      }

      const deleted = await repository.deleteByIdAndUser(accountId, userId);
      if (!deleted) {
        throw new AppError('Trading account not found.', {
          statusCode: 404,
          code: 'ACCOUNT_NOT_FOUND',
        });
      }
      return { deletedId: deleted.id };
    },

    async getRiskSettings(userId, accountId) {
      await requireOwnedAccount(accountId, userId);
      const row = await repository.findRiskSettings(accountId, userId);
      return formatRiskSettings(row);
    },

    async upsertRiskSettings(userId, accountId, settings) {
      await requireOwnedAccount(accountId, userId);
      const saved = await repository.upsertRiskSettings(accountId, userId, settings);
      return formatRiskSettings(saved);
    },

    async getPropFirmRules(userId, accountId) {
      await requireOwnedAccount(accountId, userId);
      const row = await repository.findPropFirmRules(accountId, userId);
      return formatPropFirmRules(row);
    },

    async upsertPropFirmRules(userId, accountId, rules) {
      const account = await requireOwnedAccount(accountId, userId);
      if (!isPropAccount(account.account_type)) {
        throw new AppError(
          'Prop firm rules can only be configured for PROP_CHALLENGE or PROP_FUNDED accounts.',
          {
            statusCode: 400,
            code: 'INVALID_ACCOUNT_TYPE_FOR_PROP_RULES',
          }
        );
      }

      const saved = await repository.upsertPropFirmRules(accountId, userId, rules);
      return formatPropFirmRules(saved);
    },

    async resetChallenge(userId, accountId, { resetFeeAmount = null, notes = '' } = {}) {
      const existing = await requireOwnedAccount(accountId, userId);
      if (!isPropAccount(existing.account_type)) {
        throw new AppError(
          'Challenge reset is only available for PROP_CHALLENGE or PROP_FUNDED accounts.',
          {
            statusCode: 400,
            code: 'INVALID_ACCOUNT_TYPE_FOR_PROP_RULES',
          }
        );
      }

      if (!propRefereeService || !propRefereeService.isAvailable()) {
        throw new AppError('Prop referee service is not available.', {
          statusCode: 503,
          code: 'DB_UNAVAILABLE',
        });
      }

      let normalizedFee = null;
      if (resetFeeAmount !== undefined && resetFeeAmount !== null && resetFeeAmount !== '') {
        try {
          normalizedFee = normalizeDecimalInput(resetFeeAmount, {
            allowNegative: false,
            allowZero: true,
            maxDecimals: 4,
          });
        } catch (err) {
          throw new AppError(`resetFeeAmount: ${err.message}`, {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
          });
        }
      }

      const resetResult = await propRefereeService.resetChallenge(accountId, userId);

      if (
        normalizedFee !== null &&
        Number(normalizedFee) > 0 &&
        propLedgerRepository &&
        typeof propLedgerRepository.isAvailable === 'function' &&
        propLedgerRepository.isAvailable()
      ) {
        await propLedgerRepository.createExpense(userId, {
          accountId,
          firmName: existing.prop_firm_name || existing.broker_or_firm || 'Prop Firm',
          expenseType: 'RESET_FEE',
          amount: normalizedFee,
          notes:
            typeof notes === 'string' && notes.trim()
              ? notes.trim().slice(0, 500)
              : `Challenge reset (Attempt #${resetResult.resetCycle})`,
        });
      }

      const updated = await requireOwnedAccount(accountId, userId);
      return formatAccount(updated);
    },
  };
}
