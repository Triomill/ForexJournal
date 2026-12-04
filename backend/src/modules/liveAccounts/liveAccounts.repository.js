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

export function createLiveAccountsRepository(dbPool = pool) {
  return {
    isAvailable() {
      return Boolean(dbPool);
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
           ta.id AS account_id, ta.user_id, ta.name AS account_name, ta.account_type, ta.broker_or_firm,
           ta.connection_method, ta.market_category, ta.mt5_login, ta.mt5_server,
           ta.starting_balance, ta.target_balance, ta.currency, ta.status AS account_status,
           ta.notes, ta.include_in_aggregates, ta.created_at, ta.updated_at,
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

    async findTradesForPersonalAccounts(userId, accountIds = []) {
      const activePool = ensurePool(dbPool);
      if (!accountIds || accountIds.length === 0) return [];

      const result = await activePool.query(
        `SELECT
           t.id, t.user_id, t.account_id, t.trade_date, t.opened_at, t.closed_at,
           t.pair, t.position, t.status, t.net_result, t.outcome, t.r_multiple,
           t.commission, t.swap, t.created_at,
           tp.plan_compliance
         FROM trades t
         LEFT JOIN trade_psychology tp ON tp.trade_id = t.id AND tp.user_id = t.user_id
         WHERE t.user_id = $1 AND t.account_id = ANY($2::uuid[])
         ORDER BY t.trade_date ASC, t.closed_at ASC NULLS LAST, t.created_at ASC`,
        [userId, accountIds]
      );
      return result.rows;
    },

    async findCashflowsByUser(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = ['cf.user_id = $1'];
      const values = [userId];
      if (accountId) {
        conditions.push('cf.account_id = $2');
        values.push(accountId);
      }

      const result = await activePool.query(
        `SELECT
           cf.id, cf.account_id, cf.user_id, cf.flow_type, cf.amount,
           cf.flow_date, cf.method, cf.notes, cf.created_at, cf.updated_at,
           ta.name AS account_name, ta.account_type, ta.broker_or_firm, ta.currency
         FROM account_cashflows cf
         JOIN trading_accounts ta ON ta.id = cf.account_id AND ta.user_id = cf.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY cf.flow_date DESC, cf.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findCashflowByIdAndUser(cashflowId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT
           cf.id, cf.account_id, cf.user_id, cf.flow_type, cf.amount,
           cf.flow_date, cf.method, cf.notes, cf.created_at, cf.updated_at,
           ta.name AS account_name, ta.account_type, ta.broker_or_firm, ta.currency
         FROM account_cashflows cf
         JOIN trading_accounts ta ON ta.id = cf.account_id AND ta.user_id = cf.user_id
         WHERE cf.id = $1 AND cf.user_id = $2`,
        [cashflowId, userId]
      );
      return result.rows[0] || null;
    },

    async createCashflow(
      userId,
      { accountId, flowType, amount, flowDate, method = null, notes = null }
    ) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `INSERT INTO account_cashflows (
           user_id, account_id, flow_type, amount, flow_date, method, notes
         )
         VALUES ($1, $2, $3, $4, $5::date, $6, $7)
         RETURNING id, account_id, user_id, flow_type, amount, flow_date, method, notes, created_at, updated_at`,
        [userId, accountId, flowType, amount, flowDate, method, notes]
      );
      return result.rows[0];
    },

    async deleteCashflowByIdAndUser(cashflowId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM account_cashflows
         WHERE id = $1 AND user_id = $2
         RETURNING id, account_id`,
        [cashflowId, userId]
      );
      return result.rows[0] || null;
    },

    async updateTargetBalance(accountId, userId, targetBalance) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `UPDATE trading_accounts
         SET target_balance = $1
         WHERE id = $2 AND user_id = $3 AND account_type IN ('LIVE', 'DEMO')
         RETURNING id, target_balance`,
        [targetBalance, accountId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
