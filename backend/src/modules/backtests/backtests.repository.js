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

const SESSION_SELECT = `
  SELECT
    bs.id,
    bs.user_id,
    bs.strategy_scope,
    bs.strategy_id,
    bs.custom_strategy_name,
    st.name AS strategy_name,
    bs.name,
    bs.symbol,
    bs.timeframe,
    bs.date_from,
    bs.date_to,
    bs.starting_balance,
    bs.risk_per_trade_percent,
    bs.target_trades,
    bs.status,
    bs.notes,
    bs.created_at,
    bs.updated_at
  FROM backtest_sessions bs
  LEFT JOIN strategies st
    ON st.id = bs.strategy_id AND st.user_id = bs.user_id AND st.deleted_at IS NULL
`;

const TRADE_SELECT = `
  SELECT
    bt.id, bt.session_id, bt.user_id, bt.strategy_id, st.name AS strategy_name,
    bt.trade_date, bt.symbol, bt.position, bt.outcome,
    bt.r_multiple, bt.simulated_pnl, bt.trading_session, bt.trade_grade,
    bt.entry_confidence, bt.emotions, bt.followed_rules, bt.notes, bt.screenshots,
    bt.created_at, bt.updated_at
  FROM backtest_trades bt
  LEFT JOIN strategies st
    ON st.id = bt.strategy_id AND st.user_id = bt.user_id AND st.deleted_at IS NULL
`;

export function createBacktestsRepository(dbPool = pool) {
  return {
    async findOwnedStrategy(strategyId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `SELECT id, name FROM strategies
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [strategyId, userId]
      );
      return res.rows[0] || null;
    },

    async createSession(userId, input) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `INSERT INTO backtest_sessions (
           user_id, strategy_scope, strategy_id, custom_strategy_name, name,
           symbol, timeframe, date_from, date_to, starting_balance,
           risk_per_trade_percent, target_trades, status, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id`,
        [
          userId,
          input.strategyScope,
          input.strategyId,
          input.customStrategyName,
          input.name,
          input.symbol,
          input.timeframe,
          input.dateFrom,
          input.dateTo,
          input.startingBalance,
          input.riskPerTradePercent,
          input.targetTrades,
          input.status,
          input.notes,
        ]
      );
      return this.findSessionByIdAndUser(res.rows[0].id, userId);
    },

    async findAllSessionsByUser(userId, filters = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['bs.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (filters.strategyId) {
        conditions.push(`bs.strategy_id = $${idx}`);
        values.push(filters.strategyId);
        idx += 1;
      }
      if (filters.strategyScope) {
        conditions.push(`bs.strategy_scope = $${idx}`);
        values.push(filters.strategyScope);
        idx += 1;
      }
      if (filters.status) {
        conditions.push(`bs.status = $${idx}`);
        values.push(filters.status);
        idx += 1;
      }

      const sessionsRes = await activePool.query(
        `${SESSION_SELECT}
         WHERE ${conditions.join(' AND ')}
         ORDER BY bs.created_at DESC`,
        values
      );

      if (sessionsRes.rows.length === 0) {
        return { sessions: [], tradesBySession: new Map() };
      }

      const sessionIds = sessionsRes.rows.map((r) => r.id);
      const tradesRes = await activePool.query(
        `${TRADE_SELECT}
         WHERE bt.user_id = $1 AND bt.session_id = ANY($2::uuid[])
         ORDER BY bt.trade_date ASC, bt.created_at ASC`,
        [userId, sessionIds]
      );

      const tradesBySession = new Map();
      for (const row of tradesRes.rows) {
        const list = tradesBySession.get(row.session_id) || [];
        list.push(row);
        tradesBySession.set(row.session_id, list);
      }

      return { sessions: sessionsRes.rows, tradesBySession };
    },

    async findSessionByIdAndUser(sessionId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `${SESSION_SELECT}
         WHERE bs.id = $1 AND bs.user_id = $2`,
        [sessionId, userId]
      );
      return res.rows[0] || null;
    },

    async updateSessionByIdAndUser(sessionId, userId, updates) {
      const activePool = ensurePool(dbPool);
      const columnMap = {
        name: 'name',
        symbol: 'symbol',
        timeframe: 'timeframe',
        strategyScope: 'strategy_scope',
        strategyId: 'strategy_id',
        customStrategyName: 'custom_strategy_name',
        dateFrom: 'date_from',
        dateTo: 'date_to',
        startingBalance: 'starting_balance',
        riskPerTradePercent: 'risk_per_trade_percent',
        targetTrades: 'target_trades',
        status: 'status',
        notes: 'notes',
      };

      const setClauses = [];
      const values = [];
      let idx = 1;

      for (const [key, value] of Object.entries(updates)) {
        const col = columnMap[key];
        if (!col) continue;
        setClauses.push(`${col} = $${idx}`);
        values.push(value);
        idx += 1;
      }

      if (setClauses.length === 0) {
        return this.findSessionByIdAndUser(sessionId, userId);
      }

      values.push(sessionId, userId);
      const res = await activePool.query(
        `UPDATE backtest_sessions
         SET ${setClauses.join(', ')}
         WHERE id = $${idx} AND user_id = $${idx + 1}
         RETURNING id`,
        values
      );
      if (!res.rows[0]) return null;
      return this.findSessionByIdAndUser(sessionId, userId);
    },

    async deleteSessionByIdAndUser(sessionId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `DELETE FROM backtest_sessions
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [sessionId, userId]
      );
      return res.rows[0] || null;
    },

    async findTradesBySessionAndUser(sessionId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `${TRADE_SELECT}
         WHERE bt.session_id = $1 AND bt.user_id = $2
         ORDER BY bt.trade_date ASC, bt.created_at ASC`,
        [sessionId, userId]
      );
      return res.rows;
    },

    async findTradeByIdAndSession(tradeId, sessionId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `${TRADE_SELECT}
         WHERE bt.id = $1 AND bt.session_id = $2 AND bt.user_id = $3`,
        [tradeId, sessionId, userId]
      );
      return res.rows[0] || null;
    },

    async createTrade(sessionId, userId, input) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `INSERT INTO backtest_trades (
           session_id, user_id, strategy_id, trade_date, symbol, position, outcome,
           r_multiple, simulated_pnl, trading_session, trade_grade,
           entry_confidence, emotions, followed_rules, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
          sessionId,
          userId,
          input.strategyId,
          input.tradeDate,
          input.symbol,
          input.position,
          input.outcome,
          input.rMultiple,
          input.simulatedPnl,
          input.tradingSession,
          input.tradeGrade,
          input.entryConfidence,
          input.emotions,
          input.followedRules,
          input.notes,
        ]
      );
      return this.findTradeByIdAndSession(res.rows[0].id, sessionId, userId);
    },

    async updateTradeById(tradeId, sessionId, userId, updates) {
      const activePool = ensurePool(dbPool);
      const columnMap = {
        strategyId: 'strategy_id',
        tradeDate: 'trade_date',
        symbol: 'symbol',
        position: 'position',
        outcome: 'outcome',
        rMultiple: 'r_multiple',
        simulatedPnl: 'simulated_pnl',
        tradingSession: 'trading_session',
        tradeGrade: 'trade_grade',
        entryConfidence: 'entry_confidence',
        emotions: 'emotions',
        followedRules: 'followed_rules',
        notes: 'notes',
      };

      const setClauses = [];
      const values = [];
      let idx = 1;

      for (const [key, value] of Object.entries(updates)) {
        const col = columnMap[key];
        if (!col) continue;
        setClauses.push(`${col} = $${idx}`);
        values.push(value);
        idx += 1;
      }

      if (setClauses.length === 0) {
        return this.findTradeByIdAndSession(tradeId, sessionId, userId);
      }

      values.push(tradeId, sessionId, userId);
      const res = await activePool.query(
        `UPDATE backtest_trades
         SET ${setClauses.join(', ')}
         WHERE id = $${idx} AND session_id = $${idx + 1} AND user_id = $${idx + 2}
         RETURNING id`,
        values
      );
      if (!res.rows[0]) return null;
      return this.findTradeByIdAndSession(tradeId, sessionId, userId);
    },

    async updateTradeScreenshots(tradeId, sessionId, userId, screenshotsJson) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `UPDATE backtest_trades
         SET screenshots = $1::jsonb
         WHERE id = $2 AND session_id = $3 AND user_id = $4
         RETURNING id`,
        [JSON.stringify(screenshotsJson), tradeId, sessionId, userId]
      );
      if (!res.rows[0]) return null;
      return this.findTradeByIdAndSession(tradeId, sessionId, userId);
    },

    async findLiveStatsForStrategy(userId, strategyId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'CLOSED' AND outcome != 'MISSED')::INTEGER AS closed_count,
           COUNT(*) FILTER (WHERE status = 'CLOSED' AND outcome = 'WIN')::INTEGER AS wins,
           COUNT(*) FILTER (WHERE status = 'CLOSED' AND outcome = 'LOSS')::INTEGER AS losses,
           COALESCE(SUM(net_result) FILTER (WHERE status = 'CLOSED' AND outcome != 'MISSED' AND net_result > 0), 0)::NUMERIC(14,4) AS gross_profit,
           COALESCE(ABS(SUM(net_result) FILTER (WHERE status = 'CLOSED' AND outcome != 'MISSED' AND net_result < 0)), 0)::NUMERIC(14,4) AS gross_loss,
           COALESCE(SUM(net_result) FILTER (WHERE status = 'CLOSED' AND outcome != 'MISSED'), 0)::NUMERIC(14,4) AS net_pnl,
           COALESCE(SUM(r_multiple) FILTER (WHERE status = 'CLOSED' AND outcome != 'MISSED'), 0)::NUMERIC(12,4) AS total_r
         FROM trades
         WHERE user_id = $1 AND strategy_id = $2`,
        [userId, strategyId]
      );
      return res.rows[0] || null;
    },

    async promoteStrategyAndAttachSession(userId, session, { strategyName, description, pairs, sessions }) {
      const activePool = ensurePool(dbPool);
      const client = await activePool.connect();
      try {
        await client.query('BEGIN');
        const createdRes = await client.query(
          `INSERT INTO strategies (
             user_id, name, description, applicable_pairs, applicable_sessions, status
           )
           VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
           RETURNING id, name, description, applicable_pairs, applicable_sessions, status, created_at, updated_at`,
          [userId, strategyName, description || null, pairs, sessions]
        );
        const strategy = createdRes.rows[0];

        await client.query(
          `UPDATE backtest_sessions
           SET strategy_scope = 'LIVE_PROP',
               strategy_id = $1,
               custom_strategy_name = NULL
           WHERE id = $2 AND user_id = $3`,
          [strategy.id, session.id, userId]
        );

        await client.query('COMMIT');
        return strategy;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async deleteTradeById(tradeId, sessionId, userId) {
      const activePool = ensurePool(dbPool);
      const res = await activePool.query(
        `DELETE FROM backtest_trades
         WHERE id = $1 AND session_id = $2 AND user_id = $3
         RETURNING id, screenshots`,
        [tradeId, sessionId, userId]
      );
      return res.rows[0] || null;
    },
  };
}
