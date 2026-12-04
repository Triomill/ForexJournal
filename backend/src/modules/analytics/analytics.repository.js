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

export function createAnalyticsRepository(dbPool = pool) {
  return {
    async findAccountsByUser(userId, accountIds = null) {
      const activePool = ensurePool(dbPool);
      if (accountIds && accountIds.length > 0) {
        const result = await activePool.query(
          `SELECT ta.id, ta.user_id, ta.name, ta.account_type, ta.broker_or_firm, ta.starting_balance,
                  ta.currency, ta.status, ta.include_in_aggregates, ta.created_at,
                  pf.current_phase, pf.reset_cycle
           FROM trading_accounts ta
           LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
           WHERE ta.user_id = $1 AND ta.id = ANY($2::uuid[])
           ORDER BY ta.created_at ASC`,
          [userId, accountIds]
        );
        return result.rows;
      }

      const result = await activePool.query(
        `SELECT ta.id, ta.user_id, ta.name, ta.account_type, ta.broker_or_firm, ta.starting_balance,
                ta.currency, ta.status, ta.include_in_aggregates, ta.created_at,
                pf.current_phase, pf.reset_cycle
         FROM trading_accounts ta
         LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
         WHERE ta.user_id = $1
         ORDER BY ta.created_at ASC`,
        [userId]
      );
      return result.rows;
    },

    async findTradesForAnalytics(userId, filters = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['t.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (filters.accountIds && filters.accountIds.length > 0) {
        conditions.push(`t.account_id = ANY($${idx}::uuid[])`);
        values.push(filters.accountIds);
        idx += 1;
      }
      if (filters.startDate) {
        conditions.push(`t.trade_date >= $${idx}`);
        values.push(filters.startDate);
        idx += 1;
      }
      if (filters.endDate) {
        conditions.push(`t.trade_date <= $${idx}`);
        values.push(filters.endDate);
        idx += 1;
      }
      if (filters.pair) {
        conditions.push(`t.pair = $${idx}`);
        values.push(filters.pair);
        idx += 1;
      }
      if (filters.strategyId) {
        conditions.push(`t.strategy_id = $${idx}`);
        values.push(filters.strategyId);
        idx += 1;
      }
      if (filters.position) {
        conditions.push(`t.position = $${idx}`);
        values.push(filters.position);
        idx += 1;
      }
      if (filters.outcome) {
        conditions.push(`t.outcome = $${idx}`);
        values.push(filters.outcome);
        idx += 1;
      }
      if (filters.tradingSession) {
        conditions.push(`t.trading_session = $${idx}`);
        values.push(filters.tradingSession);
        idx += 1;
      }
      if (filters.planCompliance !== undefined) {
        conditions.push(`tp.plan_compliance = $${idx}`);
        values.push(filters.planCompliance);
        idx += 1;
      }
      if (filters.emotion) {
        conditions.push(
          `($${idx} = ANY(tp.emotions_before) OR $${idx} = ANY(tp.emotions_during) OR $${idx} = ANY(tp.emotions_after))`
        );
        values.push(filters.emotion);
        idx += 1;
      }

      const result = await activePool.query(
        `SELECT
           t.id, t.user_id, t.account_id, t.strategy_id, t.trade_date, t.opened_at, t.closed_at,
           t.pair, t.position, t.status, t.net_result, t.outcome, t.r_multiple,
           t.entry_price, t.exit_price, t.lot_size, t.stop_loss, t.take_profit,
           t.commission, t.swap,
           t.trading_session, t.trade_grade, t.account_phase, t.reset_cycle, t.created_at,
           ta.name AS account_name, ta.currency AS account_currency,
           s.name AS strategy_name,
           tp.emotions_before, tp.emotions_during, tp.emotions_after,
           tp.entry_confidence, tp.mistakes, tp.plan_compliance
         FROM trades t
         INNER JOIN trading_accounts ta ON ta.id = t.account_id AND ta.user_id = t.user_id
         LEFT JOIN strategies s ON s.id = t.strategy_id AND s.user_id = t.user_id
         LEFT JOIN trade_psychology tp ON tp.trade_id = t.id AND tp.user_id = t.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY t.trade_date ASC, t.created_at ASC`,
        values
      );
      return result.rows;
    },

    async findRiskSettingsByAccount(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT * FROM risk_settings WHERE account_id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async findJournalsByMonth(userId, { month, accountIds = null }) {
      const activePool = ensurePool(dbPool);
      const conditions = ['user_id = $1', `TO_CHAR(journal_date, 'YYYY-MM') = $2`];
      const values = [userId, month];

      if (accountIds && accountIds.length > 0) {
        conditions.push(`account_id = ANY($3::uuid[])`);
        values.push(accountIds);
      }

      const result = await activePool.query(
        `SELECT id, account_id, journal_date, is_no_trade_day
         FROM daily_journals
         WHERE ${conditions.join(' AND ')}
         ORDER BY journal_date ASC`,
        values
      );
      return result.rows;
    },

    async findJournalsForAnalytics(userId, { accountIds = null, startDate = null, endDate = null } = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (accountIds && accountIds.length > 0) {
        conditions.push(`(account_id = ANY($${idx}::uuid[]) OR account_id IS NULL)`);
        values.push(accountIds);
        idx += 1;
      }
      if (startDate) {
        conditions.push(`journal_date >= $${idx}`);
        values.push(startDate);
        idx += 1;
      }
      if (endDate) {
        conditions.push(`journal_date <= $${idx}`);
        values.push(endDate);
        idx += 1;
      }

      const result = await activePool.query(
        `SELECT id, account_id, journal_date, is_no_trade_day, sit_out_assessment, no_trade_reasons
         FROM daily_journals
         WHERE ${conditions.join(' AND ')}
         ORDER BY journal_date ASC`,
        values
      );
      return result.rows;
    },

    async findPropFirmEvaluations(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = [
        'ta.user_id = $1',
        `ta.account_type IN ('PROP_CHALLENGE', 'PROP_FUNDED')`,
      ];
      const values = [userId];

      if (accountId) {
        conditions.push('ta.id = $2');
        values.push(accountId);
      }

      const result = await activePool.query(
        `SELECT
           ta.id AS account_id, ta.name AS account_name, ta.account_type, ta.broker_or_firm,
           ta.starting_balance, ta.currency, ta.status AS account_status,
           pf.id AS rules_id, pf.prop_firm_name, pf.challenge_type, pf.plan_name, pf.evaluation_stage,
           pf.current_phase, pf.reset_cycle, pf.failure_reason, pf.phase_history,
           pf.drawdown_type, pf.consistency_rule_percent,
           pf.profit_target_amount, pf.phase1_target_amount, pf.phase2_target_amount,
           pf.account_fee_amount, pf.activation_fee_amount, pf.reset_fee_amount,
           pf.profit_split_percent, pf.profit_target_percent,
           pf.daily_drawdown_limit_amount, pf.daily_drawdown_limit_percent,
           pf.max_overall_drawdown_amount, pf.max_overall_drawdown_percent,
           pf.drawdown_basis, pf.min_trading_days, pf.max_trading_days, pf.min_payout_days,
           pf.started_at, pf.ended_at
         FROM trading_accounts ta
         LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY ta.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findPersonalAccounts(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = [
        'ta.user_id = $1',
        `ta.account_type IN ('LIVE', 'DEMO')`,
      ];
      const values = [userId];

      if (accountId) {
        conditions.push('ta.id = $2');
        values.push(accountId);
      }

      const result = await activePool.query(
        `SELECT
           ta.id AS account_id, ta.name AS account_name, ta.account_type, ta.broker_or_firm,
           ta.connection_method, ta.market_category, ta.mt5_login, ta.mt5_server,
           ta.starting_balance, ta.target_balance, ta.currency, ta.status AS account_status,
           ta.notes, ta.include_in_aggregates, ta.created_at,
           rs.id AS risk_settings_id, rs.max_risk_per_trade_percent, rs.max_risk_per_trade_amount,
           rs.max_daily_loss_amount, rs.max_daily_loss_percent, rs.max_weekly_loss_amount,
           rs.max_overall_drawdown_amount, rs.max_overall_drawdown_percent,
           rs.max_trades_per_day, rs.max_consecutive_losses, rs.min_risk_reward_target
         FROM trading_accounts ta
         LEFT JOIN risk_settings rs ON rs.account_id = ta.id AND rs.user_id = ta.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY ta.created_at DESC`,
        values
      );
      return result.rows;
    },
  };
}
