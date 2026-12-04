import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';

function ensurePool(dbPool) {
  if (!dbPool) {
    throw new AppError('Database is not configured.', {
      statusCode: 503,
      code: 'DB_UNAVAILABLE',
    });
  }
  return dbPool;
}

const ACCOUNT_SELECT = `
  SELECT
    ta.id, ta.user_id, ta.name, ta.account_type, ta.broker_or_firm,
    ta.connection_method, ta.market_category, ta.mt5_login, ta.mt5_server,
    ta.starting_balance, ta.target_balance, ta.currency, ta.status, ta.notes, ta.include_in_aggregates,
    ta.created_at, ta.updated_at,
    COALESCE(t_stats.net_profit_loss, 0)::NUMERIC(14, 4) AS net_profit_loss,
    COALESCE(t_lifetime.lifetime_net_profit_loss, 0)::NUMERIC(14, 4) AS lifetime_net_profit_loss,
    COALESCE(cf_stats.total_deposits, 0)::NUMERIC(14, 4) AS total_deposits,
    COALESCE(cf_stats.total_withdrawals, 0)::NUMERIC(14, 4) AS total_withdrawals,
    COALESCE(cf_stats.net_cash_flow, 0)::NUMERIC(14, 4) AS net_cash_flow,
    COALESCE(t_stats.total_closed_trades, 0)::INTEGER AS total_closed_trades,
    COALESCE(t_lifetime.lifetime_closed_trades, 0)::INTEGER AS lifetime_closed_trades,
    COALESCE(t_stats.open_trades_count, 0)::INTEGER AS open_trades_count,
    rs.id AS rs_id, rs.max_risk_per_trade_percent, rs.max_risk_per_trade_amount,
    rs.max_daily_loss_amount, rs.max_daily_loss_percent, rs.max_weekly_loss_amount,
    rs.max_overall_drawdown_amount AS rs_max_overall_drawdown_amount,
    rs.max_overall_drawdown_percent AS rs_max_overall_drawdown_percent,
    rs.max_trades_per_day, rs.max_consecutive_losses, rs.min_risk_reward_target,
    rs.updated_at AS rs_updated_at,
    pf.id AS pf_id, pf.prop_firm_name, pf.challenge_type, pf.plan_name, pf.evaluation_stage,
    pf.current_phase, pf.reset_cycle, pf.failure_reason, pf.phase_history,
    pf.drawdown_type, pf.consistency_rule_percent,
    pf.profit_target_amount, pf.phase1_target_amount, pf.phase2_target_amount,
    pf.account_fee_amount, pf.profit_split_percent, pf.profit_target_percent,
    pf.daily_drawdown_limit_amount, pf.daily_drawdown_limit_percent,
    pf.max_overall_drawdown_amount AS pf_max_overall_drawdown_amount,
    pf.max_overall_drawdown_percent AS pf_max_overall_drawdown_percent,
    pf.drawdown_basis, pf.min_trading_days, pf.max_trading_days,
    pf.started_at, pf.ended_at, pf.updated_at AS pf_updated_at
  FROM trading_accounts ta
  LEFT JOIN risk_settings rs ON rs.account_id = ta.id AND rs.user_id = ta.user_id
  LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
  LEFT JOIN LATERAL (
    SELECT
      SUM(t.net_result) FILTER (
        WHERE t.status = 'CLOSED' AND COALESCE(t.outcome, '') <> 'MISSED'
      ) AS net_profit_loss,
      COUNT(*) FILTER (
        WHERE t.status = 'CLOSED' AND COALESCE(t.outcome, '') <> 'MISSED'
      ) AS total_closed_trades,
      COUNT(*) FILTER (WHERE t.status = 'OPEN') AS open_trades_count
    FROM trades t
    WHERE t.account_id = ta.id
      AND t.user_id = ta.user_id
      AND (
        ta.account_type NOT IN ('PROP_CHALLENGE', 'PROP_FUNDED')
        OR (
          COALESCE(t.account_phase, 'PHASE_1') = COALESCE(
            pf.current_phase,
            CASE WHEN ta.account_type = 'PROP_FUNDED' THEN 'FUNDED' ELSE 'PHASE_1' END
          )
          AND COALESCE(t.reset_cycle, 1) = COALESCE(pf.reset_cycle, 1)
        )
      )
  ) t_stats ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      SUM(t.net_result) FILTER (
        WHERE t.status = 'CLOSED' AND COALESCE(t.outcome, '') <> 'MISSED'
      ) AS lifetime_net_profit_loss,
      COUNT(*) FILTER (
        WHERE t.status = 'CLOSED' AND COALESCE(t.outcome, '') <> 'MISSED'
      ) AS lifetime_closed_trades
    FROM trades t
    WHERE t.account_id = ta.id
      AND t.user_id = ta.user_id
  ) t_lifetime ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      SUM(CASE WHEN cf.flow_type = 'DEPOSIT' THEN cf.amount ELSE 0 END) AS total_deposits,
      SUM(CASE WHEN cf.flow_type = 'WITHDRAWAL' THEN cf.amount ELSE 0 END) AS total_withdrawals,
      SUM(
        CASE
          WHEN cf.flow_type = 'DEPOSIT' THEN cf.amount
          WHEN cf.flow_type = 'WITHDRAWAL' THEN -cf.amount
          WHEN cf.flow_type = 'ADJUSTMENT' THEN cf.amount
          ELSE 0
        END
      ) AS net_cash_flow
    FROM account_cashflows cf
    WHERE cf.account_id = ta.id
      AND cf.user_id = ta.user_id
  ) cf_stats ON TRUE
`;

export function createAccountsRepository(dbPool = pool) {
  return {
    async withTransaction(callback) {
      const activePool = ensurePool(dbPool);
      const client = await activePool.connect();
      try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async createAccount(
      userId,
      {
        accountName,
        accountType,
        brokerOrFirmName,
        connectionMethod = 'MANUAL',
        marketCategory = null,
        mt5Login = null,
        mt5Server = null,
        startingBalance,
        targetBalance = null,
        currency,
        status,
        notes,
        includeInAggregates,
      },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO trading_accounts (
           user_id, name, account_type, broker_or_firm,
           connection_method, market_category, mt5_login, mt5_server,
           starting_balance, target_balance, currency, status, notes, include_in_aggregates
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id, user_id, name, account_type, broker_or_firm,
                   connection_method, market_category, mt5_login, mt5_server,
                   starting_balance, target_balance, currency, status, notes, include_in_aggregates, created_at, updated_at`,
        [
          userId,
          accountName,
          accountType,
          brokerOrFirmName,
          connectionMethod,
          marketCategory,
          mt5Login,
          mt5Server,
          startingBalance,
          targetBalance,
          currency,
          status,
          notes,
          includeInAggregates,
        ]
      );
      return result.rows[0];
    },

    async findAllByUser(userId, filters = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['ta.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (filters.status) {
        conditions.push(`ta.status = $${idx}`);
        values.push(filters.status);
        idx += 1;
      } else if (filters.includeArchived === false) {
        conditions.push(`ta.status <> 'ARCHIVED'`);
      }

      if (filters.accountType) {
        conditions.push(`ta.account_type = $${idx}`);
        values.push(filters.accountType);
        idx += 1;
      }

      if (filters.currency) {
        conditions.push(`ta.currency = $${idx}`);
        values.push(filters.currency);
        idx += 1;
      }

      const result = await activePool.query(
        `${ACCOUNT_SELECT}
         WHERE ${conditions.join(' AND ')}
         ORDER BY ta.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findByIdAndUser(accountId, userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `${ACCOUNT_SELECT}
         WHERE ta.id = $1 AND ta.user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async updateByIdAndUser(accountId, userId, updates, client = null) {
      const runner = client || ensurePool(dbPool);
      const columnMap = {
        accountName: 'name',
        accountType: 'account_type',
        brokerOrFirmName: 'broker_or_firm',
        connectionMethod: 'connection_method',
        marketCategory: 'market_category',
        mt5Login: 'mt5_login',
        mt5Server: 'mt5_server',
        startingBalance: 'starting_balance',
        targetBalance: 'target_balance',
        currency: 'currency',
        status: 'status',
        notes: 'notes',
        includeInAggregates: 'include_in_aggregates',
      };

      const setClauses = [];
      const values = [];
      let idx = 1;

      for (const [key, value] of Object.entries(updates)) {
        const column = columnMap[key];
        if (!column) continue;
        setClauses.push(`${column} = $${idx}`);
        values.push(value);
        idx += 1;
      }

      if (setClauses.length === 0) {
        return this.findByIdAndUser(accountId, userId, runner);
      }

      values.push(accountId, userId);

      const result = await runner.query(
        `UPDATE trading_accounts
         SET ${setClauses.join(', ')}
         WHERE id = $${idx} AND user_id = $${idx + 1}
         RETURNING id`,
        values
      );

      if (!result.rows[0]) {
        return null;
      }

      return this.findByIdAndUser(accountId, userId, runner);
    },

    async countAccountTrades(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT COUNT(*)::INTEGER AS trade_count
         FROM trades
         WHERE account_id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0]?.trade_count ?? 0;
    },

    async deleteByIdAndUser(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM trading_accounts
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async findRiskSettings(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, user_id, account_id,
                max_risk_per_trade_percent, max_risk_per_trade_amount,
                max_daily_loss_amount, max_daily_loss_percent, max_weekly_loss_amount,
                max_overall_drawdown_amount, max_overall_drawdown_percent,
                max_trades_per_day, max_consecutive_losses, min_risk_reward_target,
                created_at, updated_at
         FROM risk_settings
         WHERE account_id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async upsertRiskSettings(accountId, userId, settings, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO risk_settings (
           user_id, account_id,
           max_risk_per_trade_percent, max_risk_per_trade_amount,
           max_daily_loss_amount, max_daily_loss_percent, max_weekly_loss_amount,
           max_overall_drawdown_amount, max_overall_drawdown_percent,
           max_trades_per_day, max_consecutive_losses, min_risk_reward_target
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (account_id) DO UPDATE SET
           max_risk_per_trade_percent = EXCLUDED.max_risk_per_trade_percent,
           max_risk_per_trade_amount = EXCLUDED.max_risk_per_trade_amount,
           max_daily_loss_amount = EXCLUDED.max_daily_loss_amount,
           max_daily_loss_percent = EXCLUDED.max_daily_loss_percent,
           max_weekly_loss_amount = EXCLUDED.max_weekly_loss_amount,
           max_overall_drawdown_amount = EXCLUDED.max_overall_drawdown_amount,
           max_overall_drawdown_percent = EXCLUDED.max_overall_drawdown_percent,
           max_trades_per_day = EXCLUDED.max_trades_per_day,
           max_consecutive_losses = EXCLUDED.max_consecutive_losses,
           min_risk_reward_target = EXCLUDED.min_risk_reward_target
         WHERE risk_settings.user_id = $1
         RETURNING id, user_id, account_id,
                   max_risk_per_trade_percent, max_risk_per_trade_amount,
                   max_daily_loss_amount, max_daily_loss_percent, max_weekly_loss_amount,
                   max_overall_drawdown_amount, max_overall_drawdown_percent,
                   max_trades_per_day, max_consecutive_losses, min_risk_reward_target,
                   created_at, updated_at`,
        [
          userId,
          accountId,
          settings.maxRiskPerTradePercent,
          settings.maxRiskPerTradeAmount,
          settings.maxDailyLossAmount,
          settings.maxDailyLossPercent,
          settings.maxWeeklyLossAmount,
          settings.maxOverallDrawdownAmount,
          settings.maxOverallDrawdownPercent,
          settings.maxTradesPerDay,
          settings.maxConsecutiveLosses,
          settings.minRiskRewardTarget,
        ]
      );
      return result.rows[0];
    },

    async findPropFirmRules(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, user_id, account_id, prop_firm_name, challenge_type, plan_name, evaluation_stage,
                current_phase, reset_cycle, failure_reason, phase_history,
                drawdown_type, consistency_rule_percent,
                profit_target_amount, phase1_target_amount, phase2_target_amount,
                account_fee_amount, profit_split_percent, profit_target_percent,
                daily_drawdown_limit_amount, daily_drawdown_limit_percent,
                max_overall_drawdown_amount, max_overall_drawdown_percent,
                drawdown_basis, min_trading_days, max_trading_days,
                started_at, ended_at, created_at, updated_at
         FROM prop_firm_rules
         WHERE account_id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async upsertPropFirmRules(accountId, userId, rules, client = null) {
      const runner = client || ensurePool(dbPool);
      const resolvedInsertPhase =
        rules.currentPhase ||
        (rules.evaluationStage === 'FUNDED'
          ? 'FUNDED'
          : rules.evaluationStage === 'PHASE_2' || rules.evaluationStage === 'VERIFICATION'
            ? 'PHASE_2'
            : 'PHASE_1');
      const explicitUpdatePhase = rules.currentPhase ?? null;

      const result = await runner.query(
        `INSERT INTO prop_firm_rules (
           user_id, account_id, prop_firm_name, challenge_type, plan_name, evaluation_stage,
           current_phase,
           drawdown_type, consistency_rule_percent,
           profit_target_amount, phase1_target_amount, phase2_target_amount,
           account_fee_amount, profit_split_percent, profit_target_percent,
           daily_drawdown_limit_amount, daily_drawdown_limit_percent,
           max_overall_drawdown_amount, max_overall_drawdown_percent,
           drawdown_basis, min_trading_days, max_trading_days, started_at, ended_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
         ON CONFLICT (account_id) DO UPDATE SET
           prop_firm_name = EXCLUDED.prop_firm_name,
           challenge_type = EXCLUDED.challenge_type,
           plan_name = EXCLUDED.plan_name,
           evaluation_stage = EXCLUDED.evaluation_stage,
           current_phase = COALESCE($25::varchar(30), prop_firm_rules.current_phase),
           drawdown_type = EXCLUDED.drawdown_type,
           consistency_rule_percent = EXCLUDED.consistency_rule_percent,
           profit_target_amount = EXCLUDED.profit_target_amount,
           phase1_target_amount = EXCLUDED.phase1_target_amount,
           phase2_target_amount = EXCLUDED.phase2_target_amount,
           account_fee_amount = EXCLUDED.account_fee_amount,
           profit_split_percent = EXCLUDED.profit_split_percent,
           profit_target_percent = EXCLUDED.profit_target_percent,
           daily_drawdown_limit_amount = EXCLUDED.daily_drawdown_limit_amount,
           daily_drawdown_limit_percent = EXCLUDED.daily_drawdown_limit_percent,
           max_overall_drawdown_amount = EXCLUDED.max_overall_drawdown_amount,
           max_overall_drawdown_percent = EXCLUDED.max_overall_drawdown_percent,
           drawdown_basis = EXCLUDED.drawdown_basis,
           min_trading_days = EXCLUDED.min_trading_days,
           max_trading_days = EXCLUDED.max_trading_days,
           started_at = EXCLUDED.started_at,
           ended_at = EXCLUDED.ended_at
         WHERE prop_firm_rules.user_id = $1
         RETURNING id, user_id, account_id, prop_firm_name, challenge_type, plan_name, evaluation_stage,
                   current_phase, reset_cycle, failure_reason, phase_history,
                   drawdown_type, consistency_rule_percent,
                   profit_target_amount, phase1_target_amount, phase2_target_amount,
                   account_fee_amount, profit_split_percent, profit_target_percent,
                   daily_drawdown_limit_amount, daily_drawdown_limit_percent,
                   max_overall_drawdown_amount, max_overall_drawdown_percent,
                   drawdown_basis, min_trading_days, max_trading_days,
                   started_at, ended_at, created_at, updated_at`,
        [
          userId,
          accountId,
          rules.propFirmName,
          rules.challengeType,
          rules.planName ?? null,
          rules.evaluationStage,
          resolvedInsertPhase,
          rules.drawdownType ?? 'STATIC',
          rules.consistencyRulePercent ?? '0',
          rules.profitTargetAmount,
          rules.phase1TargetAmount ?? null,
          rules.phase2TargetAmount ?? null,
          rules.accountFeeAmount ?? null,
          rules.profitSplitPercent ?? null,
          rules.profitTargetPercent,
          rules.dailyDrawdownLimitAmount,
          rules.dailyDrawdownLimitPercent,
          rules.maxOverallDrawdownAmount,
          rules.maxOverallDrawdownPercent,
          rules.drawdownBasis,
          rules.minTradingDays,
          rules.maxTradingDays,
          rules.startedAt,
          rules.endedAt,
          explicitUpdatePhase,
        ]
      );
      return result.rows[0];
    },
  };
}
