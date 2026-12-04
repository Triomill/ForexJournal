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

export function createReportsRepository(dbPool = pool) {
  return {
    async recordGeneratedReport(
      userId,
      { accountId = null, reportType, exportFormat, filters = {}, storageKey = null }
    ) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `INSERT INTO reports (user_id, account_id, report_type, export_format, filters, storage_key)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING id, user_id, account_id, report_type, export_format, filters, storage_key, created_at`,
        [userId, accountId, reportType, exportFormat, JSON.stringify(filters || {}), storageKey]
      );
      return result.rows[0];
    },

    async listReportHistory(userId, limit = 25) {
      const activePool = ensurePool(dbPool);
      const result = await activePool.query(
        `SELECT r.id, r.user_id, r.account_id, r.report_type, r.export_format,
                r.filters, r.storage_key, r.created_at, ta.name AS account_name
         FROM reports r
         LEFT JOIN trading_accounts ta ON ta.id = r.account_id AND ta.user_id = r.user_id
         WHERE r.user_id = $1
         ORDER BY r.created_at DESC
         LIMIT $2`,
        [userId, limit]
      );
      return result.rows;
    },
  };
}
