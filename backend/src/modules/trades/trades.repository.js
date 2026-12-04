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

const SORT_COLUMN_MAP = {
  tradeDate: 't.trade_date',
  netResult: 't.net_result',
  pair: 't.pair',
  createdAt: 't.created_at',
};

const TRADE_SELECT = `
  SELECT
    t.id, t.user_id, t.account_id, t.strategy_id, t.broker_connection_id,
    t.source, t.external_transaction_id, t.trade_date, t.opened_at, t.closed_at,
    t.pair, t.position, t.status, t.net_result, t.outcome, t.r_multiple,
    t.entry_price, t.exit_price, t.lot_size, t.stop_loss, t.take_profit,
    t.commission, t.swap, t.trading_session, t.trade_grade, t.account_phase, t.reset_cycle, t.notes,
    t.created_at, t.updated_at,
    ta.name AS account_name, ta.currency AS account_currency,
    s.name AS strategy_name,
    tp.id AS tp_id, tp.emotions_before, tp.emotions_during, tp.emotions_after,
    tp.entry_confidence, tp.mistakes, tp.plan_compliance, tp.lessons_learned,
    tp.notes AS tp_notes, tp.updated_at AS tp_updated_at,
    COALESCE(sc.screenshots_json, '[]'::json) AS screenshots
  FROM trades t
  INNER JOIN trading_accounts ta ON ta.id = t.account_id AND ta.user_id = t.user_id
  LEFT JOIN strategies s ON s.id = t.strategy_id AND s.user_id = t.user_id AND s.deleted_at IS NULL
  LEFT JOIN trade_psychology tp ON tp.trade_id = t.id AND tp.user_id = t.user_id
  LEFT JOIN LATERAL (
    SELECT json_agg(
      json_build_object(
        'id', ts.id,
        'tradeId', ts.trade_id,
        'category', ts.category,
        'storageProvider', ts.storage_provider,
        'mimeType', ts.mime_type,
        'fileSizeBytes', ts.file_size_bytes,
        'caption', ts.caption,
        'createdAt', ts.created_at
      ) ORDER BY ts.created_at ASC
    ) AS screenshots_json
    FROM trade_screenshots ts
    WHERE ts.trade_id = t.id AND ts.user_id = t.user_id
  ) sc ON TRUE
`;

export function createTradesRepository(dbPool = pool) {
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

    async verifyAccountOwnership(accountId, userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id, currency, account_type, status FROM trading_accounts WHERE id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async verifyStrategyOwnership(strategyId, userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `SELECT id FROM strategies WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [strategyId, userId]
      );
      return result.rows[0] || null;
    },

    async createTrade(userId, data, client = null) {
      const runner = client || ensurePool(dbPool);
      try {
        const result = await runner.query(
          `INSERT INTO trades (
             user_id, account_id, strategy_id, source, external_transaction_id,
             trade_date, opened_at, closed_at, pair, position, status, net_result, outcome, r_multiple,
             entry_price, exit_price, lot_size, stop_loss, take_profit,
             commission, swap, trading_session, trade_grade, account_phase, reset_cycle, notes
           )
           VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10, $11, $12, $13, $14,
             $15, $16, $17, $18, $19,
             $20, $21, $22, $23, $24, $25, $26
           )
           RETURNING id`,
          [
            userId,
            data.accountId,
            data.strategyId,
            data.source,
            data.externalTransactionId,
            data.tradeDate,
            data.openedAt,
            data.closedAt,
            data.pair,
            data.position,
            data.status,
            data.netResult,
            data.outcome,
            data.rMultiple ?? null,
            data.entryPrice,
            data.exitPrice,
            data.lotSize,
            data.stopLoss,
            data.takeProfit,
            data.commission,
            data.swap,
            data.tradingSession,
            data.tradeGrade,
            data.accountPhase ?? 'PHASE_1',
            data.resetCycle ?? 1,
            data.notes,
          ]
        );
        return result.rows[0];
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('Duplicate imported trade for this account.', {
            statusCode: 409,
            code: 'DUPLICATE_IMPORT',
          });
        }
        throw err;
      }
    },

    async findAllByUser(userId, filters) {
      const activePool = ensurePool(dbPool);
      const conditions = ['t.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (filters.accountId) {
        conditions.push(`t.account_id = $${idx}`);
        values.push(filters.accountId);
        idx += 1;
      }
      if (filters.strategyId) {
        conditions.push(`t.strategy_id = $${idx}`);
        values.push(filters.strategyId);
        idx += 1;
      }
      if (filters.dateFrom) {
        conditions.push(`t.trade_date >= $${idx}`);
        values.push(filters.dateFrom);
        idx += 1;
      }
      if (filters.dateTo) {
        conditions.push(`t.trade_date <= $${idx}`);
        values.push(filters.dateTo);
        idx += 1;
      }
      if (filters.pair) {
        conditions.push(`t.pair = $${idx}`);
        values.push(filters.pair);
        idx += 1;
      }
      if (filters.position) {
        conditions.push(`t.position = $${idx}`);
        values.push(filters.position);
        idx += 1;
      }
      if (filters.status) {
        conditions.push(`t.status = $${idx}`);
        values.push(filters.status);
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
      if (filters.tradeGrade) {
        conditions.push(`t.trade_grade = $${idx}`);
        values.push(filters.tradeGrade);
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
      if (filters.search) {
        conditions.push(`(t.pair ILIKE $${idx} OR t.notes ILIKE $${idx} OR s.name ILIKE $${idx})`);
        values.push(`%${filters.search}%`);
        idx += 1;
      }

      const whereClause = conditions.join(' AND ');
      const sortCol = SORT_COLUMN_MAP[filters.sortBy] || 't.trade_date';
      const sortDir = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';
      const offset = (filters.page - 1) * filters.limit;

      const countRes = await activePool.query(
        `SELECT COUNT(*)::INTEGER AS total
         FROM trades t
         LEFT JOIN strategies s ON s.id = t.strategy_id AND s.user_id = t.user_id
         LEFT JOIN trade_psychology tp ON tp.trade_id = t.id AND tp.user_id = t.user_id
         WHERE ${whereClause}`,
        values
      );

      const total = countRes.rows[0]?.total ?? 0;

      const dataRes = await activePool.query(
        `${TRADE_SELECT}
         WHERE ${whereClause}
         ORDER BY ${sortCol} ${sortDir} NULLS LAST, t.created_at DESC
         LIMIT $${idx} OFFSET $${idx + 1}`,
        [...values, filters.limit, offset]
      );

      return {
        rows: dataRes.rows,
        total,
      };
    },

    async findByIdAndUser(tradeId, userId, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `${TRADE_SELECT}
         WHERE t.id = $1 AND t.user_id = $2`,
        [tradeId, userId]
      );
      return result.rows[0] || null;
    },

    async updateByIdAndUser(tradeId, userId, updates, client = null) {
      const runner = client || ensurePool(dbPool);
      const columnMap = {
        accountId: 'account_id',
        strategyId: 'strategy_id',
        tradeDate: 'trade_date',
        openedAt: 'opened_at',
        closedAt: 'closed_at',
        pair: 'pair',
        position: 'position',
        status: 'status',
        netResult: 'net_result',
        outcome: 'outcome',
        rMultiple: 'r_multiple',
        entryPrice: 'entry_price',
        exitPrice: 'exit_price',
        lotSize: 'lot_size',
        stopLoss: 'stop_loss',
        takeProfit: 'take_profit',
        commission: 'commission',
        swap: 'swap',
        tradingSession: 'trading_session',
        tradeGrade: 'trade_grade',
        accountPhase: 'account_phase',
        resetCycle: 'reset_cycle',
        notes: 'notes',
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
        return this.findByIdAndUser(tradeId, userId, runner);
      }

      values.push(tradeId, userId);

      const result = await runner.query(
        `UPDATE trades
         SET ${setClauses.join(', ')}
         WHERE id = $${idx} AND user_id = $${idx + 1}
         RETURNING id`,
        values
      );

      if (!result.rows[0]) {
        return null;
      }
      return this.findByIdAndUser(tradeId, userId, runner);
    },

    async deleteByIdAndUser(tradeId, userId) {
      const activePool = ensurePool(dbPool);
      // Fetch screenshot storage keys first so storageService can clean up disk/object files
      const screenshotsRes = await activePool.query(
        `SELECT storage_key FROM trade_screenshots WHERE trade_id = $1 AND user_id = $2`,
        [tradeId, userId]
      );

      const result = await activePool.query(
        `DELETE FROM trades
         WHERE id = $1 AND user_id = $2
         RETURNING id, account_id`,
        [tradeId, userId]
      );

      if (!result.rows[0]) {
        return null;
      }

      return {
        deletedId: result.rows[0].id,
        accountId: result.rows[0].account_id,
        storageKeys: screenshotsRes.rows.map((row) => row.storage_key),
      };
    },

    async upsertPsychology(tradeId, userId, psych, client = null) {
      const runner = client || ensurePool(dbPool);
      const result = await runner.query(
        `INSERT INTO trade_psychology (
           user_id, trade_id, emotions_before, emotions_during, emotions_after,
           entry_confidence, mistakes, plan_compliance, lessons_learned, notes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (trade_id) DO UPDATE SET
           emotions_before = EXCLUDED.emotions_before,
           emotions_during = EXCLUDED.emotions_during,
           emotions_after = EXCLUDED.emotions_after,
           entry_confidence = EXCLUDED.entry_confidence,
           mistakes = EXCLUDED.mistakes,
           plan_compliance = EXCLUDED.plan_compliance,
           lessons_learned = EXCLUDED.lessons_learned,
           notes = EXCLUDED.notes
         WHERE trade_psychology.user_id = $1
         RETURNING id, trade_id, emotions_before, emotions_during, emotions_after,
                   entry_confidence, mistakes, plan_compliance, lessons_learned, notes, updated_at`,
        [
          userId,
          tradeId,
          psych.emotionsBefore,
          psych.emotionsDuring,
          psych.emotionsAfter,
          psych.entryConfidence,
          psych.mistakes,
          psych.planCompliance,
          psych.lessonsLearned,
          psych.notes,
        ]
      );
      return result.rows[0];
    },

    async insertScreenshots(userId, tradeId, items) {
      const activePool = ensurePool(dbPool);
      const inserted = [];
      const client = await activePool.connect();
      try {
        await client.query('BEGIN');
        for (const item of items) {
          const res = await client.query(
            `INSERT INTO trade_screenshots (
               user_id, trade_id, category, storage_provider, storage_key, mime_type, file_size_bytes, caption
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id, trade_id, category, storage_provider, storage_key, mime_type, file_size_bytes, caption, created_at`,
            [
              userId,
              tradeId,
              item.category,
              item.storageProvider,
              item.storageKey,
              item.mimeType,
              item.fileSizeBytes,
              item.caption,
            ]
          );
          inserted.push(res.rows[0]);
        }
        await client.query('COMMIT');
        return inserted;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async listScreenshotsByTradeAndUser(tradeId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, trade_id, category, storage_provider, storage_key, mime_type, file_size_bytes, caption, created_at
         FROM trade_screenshots
         WHERE trade_id = $1 AND user_id = $2
         ORDER BY created_at ASC`,
        [tradeId, userId]
      );
      return result.rows;
    },

    async findScreenshotByIdAndUser(screenshotId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, user_id, trade_id, category, storage_provider, storage_key, mime_type, file_size_bytes, caption, created_at
         FROM trade_screenshots
         WHERE id = $1 AND user_id = $2`,
        [screenshotId, userId]
      );
      return result.rows[0] || null;
    },

    async deleteScreenshotByIdAndUser(screenshotId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM trade_screenshots
         WHERE id = $1 AND user_id = $2
         RETURNING id, storage_key`,
        [screenshotId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
