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

export function createPropLedgerRepository(dbPool = pool) {
  return {
    isAvailable() {
      return Boolean(dbPool);
    },

    async findPayoutsByUser(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = ['p.user_id = $1'];
      const values = [userId];
      if (accountId) {
        conditions.push('p.account_id = $2');
        values.push(accountId);
      }

      const result = await activePool.query(
        `SELECT
           p.id, p.user_id, p.account_id, p.gross_amount, p.profit_split_percent,
           p.net_payout_amount, p.fee_refund_amount, p.payout_date, p.payout_method,
           p.status, p.notes, p.created_at,
           ta.name AS account_name, ta.currency,
           pf.prop_firm_name
         FROM prop_payouts p
         JOIN trading_accounts ta ON ta.id = p.account_id AND ta.user_id = p.user_id
         LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY p.payout_date DESC, p.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findPayoutByIdAndUser(payoutId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT
           p.id, p.user_id, p.account_id, p.gross_amount, p.profit_split_percent,
           p.net_payout_amount, p.fee_refund_amount, p.payout_date, p.payout_method,
           p.status, p.notes, p.created_at,
           ta.name AS account_name, ta.currency,
           pf.prop_firm_name
         FROM prop_payouts p
         JOIN trading_accounts ta ON ta.id = p.account_id AND ta.user_id = p.user_id
         LEFT JOIN prop_firm_rules pf ON pf.account_id = ta.id AND pf.user_id = ta.user_id
         WHERE p.id = $1 AND p.user_id = $2`,
        [payoutId, userId]
      );
      return result.rows[0] || null;
    },

    async createPayout(
      userId,
      {
        accountId,
        grossAmount,
        profitSplitPercent = '80.00',
        netPayoutAmount,
        feeRefundAmount = '0.00',
        payoutDate = null,
        payoutMethod = 'Rise / Bank',
        status = 'RECEIVED',
        notes = '',
      },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO prop_payouts (
           user_id, account_id, gross_amount, profit_split_percent,
           net_payout_amount, fee_refund_amount, payout_date, payout_method, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::date, CURRENT_DATE), $8, $9, $10)
         RETURNING id, user_id, account_id, gross_amount, profit_split_percent,
                   net_payout_amount, fee_refund_amount, payout_date, payout_method,
                   status, notes, created_at`,
        [
          userId,
          accountId,
          grossAmount,
          profitSplitPercent,
          netPayoutAmount,
          feeRefundAmount,
          payoutDate,
          payoutMethod,
          status,
          notes,
        ]
      );
      return result.rows[0];
    },

    async deletePayoutByIdAndUser(payoutId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM prop_payouts
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [payoutId, userId]
      );
      return result.rows[0] || null;
    },

    async findExpensesByUser(userId, accountId = null) {
      const activePool = ensurePool(dbPool);
      const conditions = ['e.user_id = $1'];
      const values = [userId];
      if (accountId) {
        conditions.push('e.account_id = $2');
        values.push(accountId);
      }

      const result = await activePool.query(
        `SELECT
           e.id, e.user_id, e.account_id, e.firm_name, e.expense_type,
           e.amount, e.expense_date, e.notes, e.created_at,
           ta.name AS account_name, COALESCE(ta.currency, 'USD') AS currency
         FROM prop_expenses e
         LEFT JOIN trading_accounts ta ON ta.id = e.account_id AND ta.user_id = e.user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY e.expense_date DESC, e.created_at DESC`,
        values
      );
      return result.rows;
    },

    async createExpense(
      userId,
      {
        accountId = null,
        firmName,
        expenseType,
        amount,
        expenseDate = null,
        notes = '',
      },
      client = null
    ) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO prop_expenses (
           user_id, account_id, firm_name, expense_type, amount, expense_date, notes
         )
         VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE), $7)
         RETURNING id, user_id, account_id, firm_name, expense_type, amount, expense_date, notes, created_at`,
        [userId, accountId, firmName, expenseType, amount, expenseDate, notes]
      );
      return result.rows[0];
    },

    async deleteExpenseByIdAndUser(expenseId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM prop_expenses
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [expenseId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
