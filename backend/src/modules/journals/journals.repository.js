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

const JOURNAL_SELECT = `
  SELECT
    dj.id, dj.user_id, dj.account_id, dj.journal_date, dj.is_no_trade_day,
    dj.sit_out_assessment, dj.no_trade_reasons,
    dj.goals, dj.market_observations, dj.emotions, dj.performance_reflection,
    dj.mistakes, dj.lessons, dj.notes, dj.created_at, dj.updated_at,
    ta.name AS account_name, ta.currency AS account_currency,
    COALESCE(sc.screenshots_json, '[]'::json) AS screenshots
  FROM daily_journals dj
  INNER JOIN trading_accounts ta ON ta.id = dj.account_id AND ta.user_id = dj.user_id
  LEFT JOIN LATERAL (
    SELECT json_agg(
      json_build_object(
        'id', js.id,
        'dailyJournalId', js.daily_journal_id,
        'storageProvider', js.storage_provider,
        'mimeType', js.mime_type,
        'fileSizeBytes', js.file_size_bytes,
        'caption', js.caption,
        'createdAt', js.created_at
      ) ORDER BY js.created_at ASC
    ) AS screenshots_json
    FROM daily_journal_screenshots js
    WHERE js.daily_journal_id = dj.id AND js.user_id = dj.user_id
  ) sc ON TRUE
`;

export function createJournalsRepository(dbPool = pool) {
  return {
    async verifyAccountOwnership(accountId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, name, currency FROM trading_accounts WHERE id = $1 AND user_id = $2`,
        [accountId, userId]
      );
      return result.rows[0] || null;
    },

    async createJournal(userId, data) {
      const activePool = ensurePool(dbPool);
      try {
        const result = await activePool.query(
          `INSERT INTO daily_journals (
             user_id, account_id, journal_date, is_no_trade_day,
             sit_out_assessment, no_trade_reasons,
             goals, market_observations, emotions, performance_reflection,
             mistakes, lessons, notes
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           RETURNING id`,
          [
            userId,
            data.accountId,
            data.journalDate,
            data.isNoTradeDay,
            data.sitOutAssessment ?? null,
            data.noTradeReasons ?? [],
            data.goals,
            data.marketObservations,
            data.emotions,
            data.performanceReflection,
            data.mistakes,
            data.lessons,
            data.notes,
          ]
        );
        return this.findByIdAndUser(result.rows[0].id, userId);
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('A daily journal entry already exists for this account and date.', {
            statusCode: 409,
            code: 'JOURNAL_EXISTS',
          });
        }
        throw err;
      }
    },

    async findAllByUser(userId, filters = {}) {
      const activePool = ensurePool(dbPool);
      const conditions = ['dj.user_id = $1'];
      const values = [userId];
      let idx = 2;

      if (filters.accountId) {
        conditions.push(`dj.account_id = $${idx}`);
        values.push(filters.accountId);
        idx += 1;
      }
      if (filters.startDate) {
        conditions.push(`dj.journal_date >= $${idx}`);
        values.push(filters.startDate);
        idx += 1;
      }
      if (filters.endDate) {
        conditions.push(`dj.journal_date <= $${idx}`);
        values.push(filters.endDate);
        idx += 1;
      }
      if (filters.isNoTradeDay !== undefined) {
        conditions.push(`dj.is_no_trade_day = $${idx}`);
        values.push(filters.isNoTradeDay);
        idx += 1;
      }

      const result = await activePool.query(
        `${JOURNAL_SELECT}
         WHERE ${conditions.join(' AND ')}
         ORDER BY dj.journal_date DESC, dj.created_at DESC`,
        values
      );
      return result.rows;
    },

    async findByIdAndUser(journalId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `${JOURNAL_SELECT}
         WHERE dj.id = $1 AND dj.user_id = $2`,
        [journalId, userId]
      );
      return result.rows[0] || null;
    },

    async findTradesForDateAndAccount(accountId, journalDate, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, pair, position, status, net_result, outcome, trade_date, trading_session
         FROM trades
         WHERE account_id = $1 AND trade_date = $2 AND user_id = $3
         ORDER BY created_at ASC`,
        [accountId, journalDate, userId]
      );
      return result.rows;
    },

    async updateByIdAndUser(journalId, userId, updates) {
      const activePool = ensurePool(dbPool);
      const columnMap = {
        journalDate: 'journal_date',
        isNoTradeDay: 'is_no_trade_day',
        sitOutAssessment: 'sit_out_assessment',
        noTradeReasons: 'no_trade_reasons',
        goals: 'goals',
        marketObservations: 'market_observations',
        emotions: 'emotions',
        performanceReflection: 'performance_reflection',
        mistakes: 'mistakes',
        lessons: 'lessons',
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
        return this.findByIdAndUser(journalId, userId);
      }

      values.push(journalId, userId);

      try {
        const result = await activePool.query(
          `UPDATE daily_journals
           SET ${setClauses.join(', ')}
           WHERE id = $${idx} AND user_id = $${idx + 1}
           RETURNING id`,
          values
        );

        if (!result.rows[0]) {
          return null;
        }
        return this.findByIdAndUser(journalId, userId);
      } catch (err) {
        if (err?.code === '23505') {
          throw new AppError('A daily journal entry already exists for this account and date.', {
            statusCode: 409,
            code: 'JOURNAL_EXISTS',
          });
        }
        throw err;
      }
    },

    async deleteByIdAndUser(journalId, userId) {
      const activePool = ensurePool(dbPool);
      const shotsRes = await activePool.query(
        `SELECT storage_key FROM daily_journal_screenshots WHERE daily_journal_id = $1 AND user_id = $2`,
        [journalId, userId]
      );

      const result = await activePool.query(
        `DELETE FROM daily_journals
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [journalId, userId]
      );

      if (!result.rows[0]) {
        return null;
      }

      return {
        deletedId: result.rows[0].id,
        storageKeys: shotsRes.rows.map((r) => r.storage_key),
      };
    },

    async insertScreenshots(userId, journalId, items) {
      const activePool = ensurePool(dbPool);
      const inserted = [];
      const client = await activePool.connect();
      try {
        await client.query('BEGIN');
        for (const item of items) {
          const res = await client.query(
            `INSERT INTO daily_journal_screenshots (
               user_id, daily_journal_id, storage_provider, storage_key, mime_type, file_size_bytes, caption
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, daily_journal_id, storage_provider, storage_key, mime_type, file_size_bytes, caption, created_at`,
            [
              userId,
              journalId,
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

    async findScreenshotByIdAndUser(screenshotId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT id, user_id, daily_journal_id, storage_provider, storage_key, mime_type, file_size_bytes, caption, created_at
         FROM daily_journal_screenshots
         WHERE id = $1 AND user_id = $2`,
        [screenshotId, userId]
      );
      return result.rows[0] || null;
    },

    async deleteScreenshotByIdAndUser(screenshotId, userId) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `DELETE FROM daily_journal_screenshots
         WHERE id = $1 AND user_id = $2
         RETURNING id, storage_key`,
        [screenshotId, userId]
      );
      return result.rows[0] || null;
    },
  };
}
