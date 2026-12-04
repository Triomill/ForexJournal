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

const STRATEGY_WITH_STATS_SELECT = `
  SELECT
    s.id, s.user_id, s.name, s.description, s.trading_rules,
    s.entry_conditions, s.exit_conditions, s.risk_management_rules,
    s.applicable_pairs, s.applicable_sessions, s.status, s.deleted_at,
    s.created_at, s.updated_at,
    COALESCE(stats.total_closed_trades, 0)::INTEGER AS total_closed_trades,
    COALESCE(stats.winning_trades, 0)::INTEGER AS winning_trades,
    COALESCE(stats.losing_trades, 0)::INTEGER AS losing_trades,
    COALESCE(stats.break_even_trades, 0)::INTEGER AS break_even_trades,
    COALESCE(stats.gross_profit, 0)::NUMERIC(14, 4) AS gross_profit,
    COALESCE(stats.gross_loss, 0)::NUMERIC(14, 4) AS gross_loss,
    COALESCE(stats.net_profit_loss, 0)::NUMERIC(14, 4) AS net_profit_loss
  FROM strategies s
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*) FILTER (WHERE t.status = 'CLOSED') AS total_closed_trades,
      COUNT(*) FILTER (WHERE t.status = 'CLOSED' AND t.outcome = 'WIN') AS winning_trades,
      COUNT(*) FILTER (WHERE t.status = 'CLOSED' AND t.outcome = 'LOSS') AS losing_trades,
      COUNT(*) FILTER (WHERE t.status = 'CLOSED' AND t.outcome = 'BREAK_EVEN') AS break_even_trades,
      COALESCE(SUM(t.net_result) FILTER (WHERE t.status = 'CLOSED' AND t.net_result > 0), 0) AS gross_profit,
      COALESCE(ABS(SUM(t.net_result) FILTER (WHERE t.status = 'CLOSED' AND t.net_result < 0)), 0) AS gross_loss,
      COALESCE(SUM(t.net_result) FILTER (WHERE t.status = 'CLOSED'), 0) AS net_profit_loss
    FROM trades t
    LEFT JOIN trading_accounts ta ON ta.id = t.account_id AND ta.user_id = t.user_id
    LEFT JOIN prop_firm_rules pf ON pf.account_id = t.account_id AND pf.user_id = t.user_id
    WHERE t.strategy_id = s.id
      AND t.user_id = s.user_id
      AND COALESCE(t.outcome, '') <> 'MISSED'
      AND (
        ta.id IS NULL
        OR ta.account_type NOT IN ('PROP_CHALLENGE', 'PROP_FUNDED')
        OR (
          COALESCE(t.account_phase, 'PHASE_1') = COALESCE(
            pf.current_phase,
            CASE WHEN ta.account_type = 'PROP_FUNDED' THEN 'FUNDED' ELSE 'PHASE_1' END
          )
          AND COALESCE(t.reset_cycle, 1) = COALESCE(pf.reset_cycle, 1)
        )
      )
  ) stats ON TRUE
`;

export function createStrategiesRepository(dbPool = pool) {
  return {
    async createStrategy(userId, input) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `INSERT INTO strategies (
           user_id, name, description, trading_rules, entry_conditions,
           exit_conditions, risk_management_rules, applicable_pairs, applicable_sessions, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          userId,
          input.name,
          input.description,
          input.tradingRules,
          input.entryConditions,
          input.exitConditions,
          input.riskManagementRules,
          input.applicablePairs,
          input.applicableSessions,
          input.status,
        ]
      );
      return this.findByIdAndUser(result.rows[0].id, userId);
    },

    async findAllByUser(userId, filters = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['s.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (!filters.includeDeleted) {
        conditions.push('s.deleted_at IS NULL');
      }

      if (filters.status) {
        conditions.push(`s.status = $${idx}`);
        values.push(filters.status);
        idx += 1;
      }

      const result = await activePool.query(
        `${STRATEGY_WITH_STATS_SELECT}
         WHERE ${conditions.join(' AND ')}
         ORDER BY s.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findByIdAndUser(strategyId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `${STRATEGY_WITH_STATS_SELECT}
         WHERE s.id = $1 AND s.user_id = $2 AND s.deleted_at IS NULL`,
        [strategyId, userId]
      );
      return result.rows[0] || null;
    },

    async updateByIdAndUser(strategyId, userId, updates) {
      const activePool = ensurePool(dbPool);
      const columnMap = {
        name: 'name',
        description: 'description',
        tradingRules: 'trading_rules',
        entryConditions: 'entry_conditions',
        exitConditions: 'exit_conditions',
        riskManagementRules: 'risk_management_rules',
        applicablePairs: 'applicable_pairs',
        applicableSessions: 'applicable_sessions',
        status: 'status',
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
        return this.findByIdAndUser(strategyId, userId);
      }

      values.push(strategyId, userId);

      const result = await activePool.query(
        `UPDATE strategies
         SET ${setClauses.join(', ')}
         WHERE id = $${idx} AND user_id = $${idx + 1} AND deleted_at IS NULL
         RETURNING id`,
        values
      );

      if (!result.rows[0]) {
        return null;
      }

      return this.findByIdAndUser(strategyId, userId);
    },

    async deleteByIdAndUser(strategyId, userId) {
      const activePool = ensurePool(dbPool);
      // Soft-delete preserves historical trade records cleanly (BR-014)
      const result = await activePool.query(
        `UPDATE strategies
         SET deleted_at = NOW(), status = 'ARCHIVED'
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING id`,
        [strategyId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
